# Module 02: Categorical Encoding: One-Hot, Ordinal, and Target Encoding

<!-- hero: hld -->
**Track 05: Feature Engineering & Feature Stores · Lesson 3 of 10** · Prerequisites: Working knowledge of probability theory, Bayes' theorem, cross-validation architectures, hash functions, and linear algebra; [Module 01: Feature Scaling](../01-scaling-normalization-and-power-transforms/README.md)

> [!sixty]
> 1. **One-Hot Encoding without `drop='first'` breaks OLS.** Including all $K$ binary columns alongside an intercept creates exact multicollinearity ($\sum E_{ik} = 1$), making $X^T X$ singular unless regularized or dropped.
> 2. **Ordinal encoding imposes a fake Euclidean metric.** Mapping nominal categories to `{0, 1, 2}` forces linear and neural models to assume equal spacing and ordered midpoints.
> 3. **In-sample target encoding is a direct label leak.** For rare categories ($n_k = 1$), $\bar{y}_k = y_i$, letting the model memorize training labels while collapsing in production.
> 4. **Safe target encoding pairs OOF folds with Empirical Bayes smoothing.** Computing out-of-fold means with $m$-estimate shrinkage $\frac{n_k \bar{y}_k + m \bar{y}_{\text{global}}}{n_k + m}$ eliminates self-leakage and regularizes rare levels.
> 5. **Feature hashing scales to unbounded vocabularies in $\mathcal{O}(1)$ dictionary RAM.** A signed hash trick preserves inner products in expectation, provided bucket size $B$ is large enough to avoid Birthday Paradox collisions.

> [!TIP]
> **The Target Encoding Leakage Principle:** Never compute target statistics using an observation's own label ($y_i$). A naive mean target encoder creates a deterministic proxy for the label, collapsing training loss to zero while completely blinding the model to validation generalization. Target encoding in production demands out-of-fold (OOF) K-fold partitioning, empirical Bayes / m-estimate smoothing, and defensive noise injection.

## Roadmap

High-cardinality categorical features like merchant IDs, ZIP codes, and URLs carry massive predictive signal—yet naive encoding either explodes dimensionality or silently leaks target labels.

After this lecture you will be able to:
- Prevent the Dummy Variable Trap in linear models and explain why high-cardinality One-Hot Encoding degrades tree ensembles.
- Implement leak-free Out-of-Fold (OOF) target encoding with Empirical Bayes ($m$-estimate) smoothing and CatBoost ordered permutations.
- Prove how signed Feature Hashing (`MurmurHash3` + sign hash) preserves inner products with zero vocabulary dictionary storage.
- Choose the right encoder for low, moderate, and unbounded cardinalities across linear, neural, and GBDT architectures.

> [!key]
> Never let a row's own label enter its encoded feature: use OOF folds + Empirical Bayes smoothing for batch target encoding, ordered permutations for CatBoost, and signed hashing for unbounded streaming vocabularies.

<!-- play: ml-feature-leakage-lab -->

---

## Why This Matters, and a Constructed Production Incident

> **A constructed scenario, not a documented incident.** The company, system, dates, figures and quotes in this section are invented to make the failure concrete. No source backs them, so do not cite them as real. Take the failure mechanism from it, not the numbers.

Categorical features—such as user device models, merchant IDs, postal codes, search queries, and medical diagnosis codes—carry high-entropy predictive signals in real-world tabular data. However, machine learning algorithms operate strictly on mathematical vectors over $\mathbb{R}^D$. Translating discrete symbol sets into continuous geometric coordinates is one of the most failure-prone operations in feature engineering.

Consider this constructed post-mortem, set at a tier-1 payment processor:

```
================================================================================
INCIDENT POST-MORTEM REPORT: INC-77102
SEVERITY: P1 (Critical Financial Loss)
TITLE: \$6.8M Payment Fraud Surge Due to In-Sample Target Encoding Leakage
DATE: August 19, 2024
================================================================================

1. EXECUTIVE SUMMARY
Following the deployment of FraudEngine v4.0, which introduced target encoding
for 180,000 distinct 'merchant_id' categories, offline validation reported an
unprecedented 99.4% precision and 98.1% recall. Upon production release, actual
live fraud detection precision collapsed to 31.2%, while fraudulent transaction
volume surged, resulting in \$6.8M in chargeback losses within 14 days before the
model was rolled back.

2. ROOT CAUSE ANALYSIS (5 WHYS)
- Why did live precision collapse? The production model failed to flag fraudulent
  transactions originating from newly compromised merchant accounts.
- Why did it fail on new accounts? The feature 'merchant_fraud_risk_score' was
  computed offline using global in-sample mean target encoding:
  S_k = mean(y | merchant = k).
- What happened on rare merchants? Over 45,000 merchants had exactly one transaction
  in the training set (n = 1). For those rows, if y = 1, S_k was set to 1.0; if y = 0,
  S_k was set to 0.0.
- Why was this catastrophic? The downstream LightGBM model learned a single decision rule:
  "IF merchant_fraud_risk_score == 1.0 THEN FRAUD". The model memorized the target
  labels via the feature itself, achieving near-zero training loss and leaking
  information into the validation set during flawed cross-validation.
- What happened in production? In live inference, new or rare merchants defaulted
  to the global prior (0.012). Because the model had never learned real behavioral
  signals (velocity, geolocation jumps, amount anomalies), it ignored the true
  fraudulent patterns.

3. ARCHITECTURAL REMEDIATION
- Complete removal of in-sample target encoding across all pipelines.
- Implementation of strict 5-fold Out-of-Fold (OOF) target encoding with Empirical
  Bayes m-estimate smoothing and Gaussian noise regularization.
- Automated CI pipeline verification asserting that feature-target mutual information
  on single-count categories does not exceed population baseline bounds.
================================================================================
```

---

## 1. Architectural & Mathematical Mental Model

### Categorical Variable Taxonomy

Before selecting an encoding strategy, categoricals must be classified by cardinality and semantics:

```mermaid
flowchart TD
    K{"Cardinality K"} -->|"Low, K<=10"| Order{"Natural order?"}
    Order -->|Yes| Ordinal["Ordinal encoding"]
    Order -->|No| OHE["One-hot<br/>drop first for linear models"]
```

**Step 2: Encode moderate-cardinality features**

```mermaid
flowchart TD
    Model{"Model type"} -->|"Linear / neural"| Target["OOF target encoding<br/>Empirical Bayes smoothing"]
    Model -->|"LightGBM / CatBoost"| Native["Native categorical<br/>or ordered encoding"]
```

**Step 3: Handle high-cardinality features**

```mermaid
flowchart TD
    Scale{"K > 1000<br/>Serving mode"} -->|"Batch"| Target["Smoothed target encoding"]
    Scale -->|"Streaming / unbounded vocab"| Hash["MurmurHash3<br/>with sign hash"]
```

---

### 1. One-Hot Encoding (OHE) and the Dummy Variable Trap

One-Hot Encoding maps a discrete categorical variable $X$ with $K$ unique levels $\{c_1, \dots, c_K\}$ into a binary indicator vector $E \in \{0, 1\}^K$:
$$E_{ik} = \mathbb{I}(x_i = c_k) = \begin{cases} 1 & \text{if } x_i = c_k \\ 0 & \text{otherwise} \end{cases}$$

#### The Dummy Variable Trap and Multicollinearity
In an unregularized linear model with an intercept term:
$$y_i = \beta_0 + \sum_{k=1}^K \beta_k E_{ik} + \epsilon_i$$

Because every observation belongs to exactly one category, the sum across all columns is strictly constant:
$$\sum_{k=1}^K E_{ik} = 1, \quad \forall i \in \{1, \dots, N\}$$

This creates exact **multicollinearity**. The design matrix $X = [1, E_1, \dots, E_K]$ has rank at most $K$, but contains $K+1$ columns. The Gram matrix $X^T X$ is strictly non-invertible ($\det(X^T X) = 0$). Ordinary Least Squares (OLS) has infinitely many solutions, and parameter variances explode to infinity.

```mermaid
flowchart LR
    subgraph Trap["The Dummy Variable Trap"]
        Col1["E_1 (Is_US)"] --> Sum["Sum = [1, 1, ..., 1]^T"]
        Col2["E_2 (Is_UK)"] --> Sum
        Col3["E_3 (Is_CA)"] --> Sum
        Intercept["Intercept Beta_0 * [1, 1, ..., 1]^T"]
    end
    Sum -.->|"Linearly Dependent"| Intercept
```

**Production Solutions:**
1. **Unregularized Linear Models (OLS, GLM):** Must drop one reference category (`drop='first'`), resulting in $K-1$ degrees of freedom. Each coefficient $\beta_k$ represents the expected difference relative to the omitted baseline category.
2. **Regularized Models (Ridge, Lasso, ElasticNet):** Keep all $K$ categories (`drop=None`). The $L_2$ penalty $\lambda \|w\|_2^2$ conditions the Hessian $(X^T X + \lambda I)^{-1}$, making it strictly invertible while treating all categories symmetrically.
3. **Tree-Based Models:** Slicing high-cardinality nominals into $K$ separate binary one-hot columns degrades tree construction:
   - Slices data into highly asymmetric splits ($1$ vs $K-1$).
   - Dilutes statistical sample size at deep tree leaves.
   - Requires $\mathcal{O}(K)$ split evaluations, slowing training dramatically.

---

### 2. Ordinal Encoding: When Distance is Valid

Ordinal encoding maps categorical symbols to integers:
$$g(c_k) = k, \quad \text{where } k \in \{0, 1, \dots, K-1\}$$

**The Core Assumption:** Ordinal encoding imposes an artificial metric space $(\mathbb{R}, d)$ with Euclidean metric $d(c_a, c_b) = |a - b|$.
- **Legitimate Use Case:** When categories possess a natural, monotonically aligned hierarchy:
  $$\text{Education: } \{\text{High School}: 0, \text{Bachelors}: 1, \text{Masters}: 2, \text{PhD}: 3\}$$
- **Severe Anti-Pattern in Linear / Neural Models:** Assigning integers to nominal variables (e.g., $\{\text{Red}: 0, \text{Green}: 1, \text{Blue}: 2\}$) forces the model to assume that:
  $$\text{Blue} - \text{Green} = \text{Green} - \text{Red} \quad \text{and} \quad \text{Average}(\text{Red}, \text{Blue}) = \text{Green}$$
  This injects artificial geometric curvature into linear hyperplanes, destroying predictive validity.

---

### 3. Target Encoding with Empirical Bayes Smoothing

Target encoding replaces category $c_k$ with the expected value of the target variable conditional on membership in that category:
$$S_k = \mathbb{E}[Y \mid X = c_k]$$

#### The Rare Category Problem & Overfitting
Given a sample of size $n_k$ for category $c_k$, the naive empirical sample mean is:
$$\bar{y}_k = \frac{1}{n_k} \sum_{i \in I_k} y_i, \quad \text{where } I_k = \{i : x_i = c_k\}$$

By the Central Limit Theorem, the variance of this estimator is:
$$\operatorname{Var}(\bar{y}_k) = \frac{\sigma^2}{n_k}$$

When $n_k$ is small (e.g., $n_k = 1$ or $2$), $\bar{y}_k$ is dominated by sample variance. If a rare merchant processed one transaction that was fraudulent ($y=1$), $\bar{y}_k = 1.0$. The model assigns high risk purely due to sample sparsity.

#### Empirical Bayes / m-Estimate Smoothing
To regularize rare categories toward the global prior mean $\bar{y}_{\text{global}}$, we formulate an Empirical Bayes shrinkage estimator:
$$S_k = \lambda(n_k) \bar{y}_k + (1 - \lambda(n_k)) \bar{y}_{\text{global}}$$

> [!model]
> Think of Empirical Bayes smoothing like **rating a brand-new restaurant**: if a café has 1 five-star review ($n_k = 1$), you don't assume it's a 5.0 Michelin star—you pull its score toward the citywide average ($m$ pseudocounts) until enough reviews accumulate to trust the local mean.

Where $\lambda(n_k) \in [0, 1]$ is a monotonically increasing weighting function satisfying $\lim_{n \to \infty} \lambda(n) = 1$ and $\lambda(0) = 0$.

```mermaid
flowchart TD
    Local["Local mean y_bar_k<br/>Noisy when n is small"] --> Shrink["Shrink toward global prior<br/>Weight lambda(n_k)"]
    Shrink --> Smoothed["Smoothed feature S_k"]
```

##### 1. The m-Estimate Formulation
$$\lambda(n_k) = \frac{n_k}{n_k + m}$$
Where $m > 0$ represents the "pseudocount" or strength of the prior. If $m = 10$, a category must have 10 observations before its local mean carries equal weight to the global population mean:
$$S_k = \frac{n_k \bar{y}_k + m \bar{y}_{\text{global}}}{n_k + m} = \frac{\sum_{i \in I_k} y_i + m \bar{y}_{\text{global}}}{n_k + m}$$

##### 2. The Micci-Barreca (Sigmoidal) Formulation
Micci-Barreca (2001) proposed a smooth S-curve parameterized by an inflection threshold $k$ and scale $f$:
$$\lambda(n_k) = \frac{1}{1 + e^{-(n_k - k) / f}}$$
When $n_k \ll k$, $\lambda \approx 0$ (fully shrunk to global mean). When $n_k \gg k$, $\lambda \approx 1$ (relies fully on category mean).

---

### Out-of-Fold (OOF) K-Fold Target Encoding Architecture

Even with smoothing, computing $S_k$ across the entire training partition creates **in-sample target leakage**: the target value $y_i$ of observation $i$ directly affects its own feature value $S(x_i)$.

To completely eliminate target leakage during training, we implement **Out-of-Fold (OOF) Target Encoding**:

```mermaid
sequenceDiagram
    autonumber
    participant Split as K-fold splitter
    participant Train as K-1 train folds
    participant OOF as OOF features

    loop Each holdout fold j
        Split->>Train: Select all folds except j
        Train->>Train: Compute category means and counts
        Train->>OOF: Encode fold j with smoothed means
        Note over Train,OOF: Holdout labels never enter their own features
    end
    OOF->>OOF: Combine all encoded folds
```

1. **Training Pass:** Partition training set $\mathcal{D}_{\text{train}}$ into $K$ disjoint subsets $\mathcal{F}_1, \dots, \mathcal{F}_K$.
   For each fold $j \in \{1, \dots, K\}$:
   - Compute category statistics using data in all folds *except* $\mathcal{F}_j$:
     $$\bar{y}_{k}^{(-j)} = \frac{\sum_{i \notin \mathcal{F}_j : x_i = c_k} y_i}{n_k^{(-j)}}, \quad \bar{y}_{\text{global}}^{(-j)} = \frac{\sum_{i \notin \mathcal{F}_j} y_i}{N - |\mathcal{F}_j|}$$
   - Apply smoothed target encoding to observations $i \in \mathcal{F}_j$:
     $$S_{ij} = \frac{n_k^{(-j)} \bar{y}_k^{(-j)} + m \bar{y}_{\text{global}}^{(-j)}}{n_k^{(-j)} + m}$$
2. **Serving Pass (Inference):**
   Compute statistics across the **entire** training set $\mathcal{D}_{\text{train}}$ once. At inference time, map incoming test/production categories using this master lookup table. If an unseen category arrives, return the global training prior $\bar{y}_{\text{global}}$.

---

### CatBoost Ordered Target Encoding

While OOF encoding prevents target leakage in standard batch datasets, gradient boosted decision trees train hundreds of sequential trees on the same data. If standard target encoding is used, later trees can still overfit to the conditional target shifts.

CatBoost (Prokhorenkova et al., 2018) introduced **Ordered Target Encoding**, which simulates an online arrival process via random permutations:

```mermaid
flowchart TD
    Perm["Random order sigma"] --> Row["At step t, encode x_sigma(t)"]
    Row --> Prior["Use only labels from tau < t"]
```

Let $\sigma = (\sigma(1), \dots, \sigma(N))$ be a random permutation of the training instances.
For observation $\sigma(t)$ at position $t$, its categorical feature is computed strictly using observations that appeared **before** it in the permutation ($\tau < t$):

$$\hat{x}_{\sigma(t)} = \frac{\sum_{\tau < t : x_{\sigma(\tau)} = x_{\sigma(t)}} y_{\sigma(\tau)} + a \cdot P}{\sum_{\tau < t : x_{\sigma(\tau)} = x_{\sigma(t)}} 1 + a}$$

Where:
- $P$ is the global prior mean $\frac{1}{N} \sum_{i=1}^N y_i$.
- $a > 0$ is the prior weight parameter.

**Mathematical Advantage:** Because $\hat{x}_{\sigma(t)}$ uses only the history $\tau < t$, the expectation $\mathbb{E}[\hat{x}_{\sigma(t)} \mid y_{\sigma(t)}] = \mathbb{E}[\hat{x}_{\sigma(t)}]$, breaking the statistical link between an observation's feature and its own label. To minimize variance, CatBoost samples multiple independent permutations across boosting iterations.

---

### The Hashing Trick (Feature Hashing)

When handling ultra-high cardinality variables (e.g., User IDs with $K = 50,000,000$ or raw URL strings) in streaming or memory-constrained distributed environments, maintaining vocabulary dictionaries or target tables in RAM is infeasible.

The **Hashing Trick** (Moody 1989; Weinberger et al., 2009) projects an unbounded symbol space $\mathcal{S}$ directly into a fixed $B$-dimensional space using hash functions, requiring **zero dictionary storage**.

**Step 1: Hash the token into a bucket and sign**

```mermaid
flowchart TD
    Token["Token s"] --> Hash["MurmurHash3 h(s)"]
    Token --> Sign["Independent sign hash xi(s)"]
    Hash --> Bucket["Bucket j = h(s) mod B"]
    Sign --> Value["Sign xi in {-1,+1}"]
```

**Step 2: Write the signed feature**

```mermaid
flowchart TD
    Bucket["Bucket j"] --> Vector["Sparse vector column j"]
    Value["Sign xi"] --> Vector
```

Let $h: \mathcal{S} \to \{0, \dots, B-1\}$ be a uniform hash function, and let $\xi: \mathcal{S} \to \{-1, +1\}$ be an independent sign hash function.
The feature vector $\phi(x) \in \mathbb{R}^B$ is defined coordinate-wise as:
$$\phi_j(x) = \sum_{s \in x : h(s) = j} \xi(s)$$

#### Mathematical Guarantee of Inner Product Preservation
**Theorem (Weinberger et al., 2009):** The hashing trick provides an **unbiased estimator** of the original inner product:
$$\mathbb{E}[\langle \phi(u), \phi(v) \rangle] = \langle u, v \rangle$$

*Proof:*
$$\langle \phi(u), \phi(v) \rangle = \sum_{j=0}^{B-1} \phi_j(u) \phi_j(v) = \sum_{j=0}^{B-1} \left( \sum_{s \in u : h(s)=j} \xi(s) u_s \right) \left( \sum_{t \in v : h(t)=j} \xi(t) v_t \right)$$
$$= \sum_{s \in u} \sum_{t \in v} \xi(s) \xi(t) u_s v_t \cdot \mathbb{I}(h(s) = h(t))$$

Taking expectation over the random hash family:
- If $s = t$: $h(s) = h(t)$ always, and $\xi(s)^2 = 1$. The expectation is $u_s v_s$.
- If $s \neq t$: By pairwise independence of $h$ and $\xi$, $\mathbb{E}[\xi(s)\xi(t)] = \mathbb{E}[\xi(s)]\mathbb{E}[\xi(t)] = 0 \times 0 = 0$.

Therefore:
$$\mathbb{E}[\langle \phi(u), \phi(v) \rangle] = \sum_{s \in u \cap v} u_s v_s = \langle u, v \rangle$$

The variance induced by random hash collisions decays inversely with the bucket size $B$:
$$\operatorname{Var}(\langle \phi(u), \phi(v) \rangle) = \frac{1}{B} \left( \|u\|_2^2 \|v\|_2^2 + \langle u, v \rangle^2 \right)$$

---

## 2. Systematic Comparison Grids

### Categorical Encoding Strategies Comparison

| Method | Cardinality Tolerance | Output Dimension | Memory Footprint | Handles Unseen Levels? | Preserves Linear Convexity? | Risk of Target Leakage | Production Serving Overhead |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **One-Hot Encoding** | Low ($K < 50$) | $K$ (or $K-1$) | $\mathcal{O}(N \cdot K)$ | Yes (`handle_unknown`) | **Yes** | Zero | Low (Sparse lookup) |
| **Ordinal Encoding** | Moderate (if ordered) | $1$ | $\mathcal{O}(K)$ map | Yes (Maps to -1) | **No** (Imposes false metric) | Zero | Lowest ($\mathcal{O}(1)$ array index) |
| **Target Encoding (Naive)** | High ($K > 10^5$) | $1$ | $\mathcal{O}(K)$ table | Yes (Global mean) | Yes | **EXTREME (Catastrophic)** | Lowest ($\mathcal{O}(1)$ hash lookup) |
| **OOF Smoothed Target** | High ($K > 10^5$) | $1$ | $\mathcal{O}(K)$ table | Yes (Global mean) | Yes | **Zero (Leak-Free)** | Lowest ($\mathcal{O}(1)$ hash lookup) |
| **CatBoost Ordered** | High ($K > 10^5$) | $1$ | Tree internal | Yes | Tree-only | Zero (Permutation safe) | Built into tree traversal |
| **Feature Hashing** | **Unbounded ($10^9$)** | Fixed $B$ (e.g. $2^{18}$) | **$\mathcal{O}(1)$ (Zero dict)** | **Yes (Automatic)** | Yes (Inner product preserved)| Zero | Compute hash per token |

---

## 3. Production Implementation from Scratch

Below is a production-grade, scikit-learn-compatible implementation of:
1. `LeakFreeTargetEncoder`: Features $K$-fold Out-of-Fold training, empirical Bayes $m$-estimate smoothing, Gaussian noise injection, and safe serialization.
2. `ProductionFeatureHasher`: Implements MurmurHash3-based sign hashing with configurable bucket sizes for streaming ingestion.

```python
"""
production_categorical_encoders.py
Enterprise-grade, leak-free categorical encoders:
- LeakFreeTargetEncoder (K-Fold OOF + Empirical Bayes m-estimate)
- ProductionFeatureHasher (MurmurHash3 + Sign hashing trick)
"""

from __future__ import annotations
import mmh3
import numpy as np
import pandas as pd
from typing import Dict, List, Optional, Tuple, Union
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.model_selection import KFold
from sklearn.utils.validation import check_is_fitted


class LeakFreeTargetEncoder(BaseEstimator, TransformerMixin):
    """
    Production-grade Out-of-Fold Target Encoder.
    
    Prevents target leakage via:
    1. K-Fold Out-of-Fold partitioning during training fit_transform.
    2. Empirical Bayes m-estimate smoothing against global prior.
    3. Gaussian noise regularization during training.
    4. Safe fallback to global prior for unseen categories at inference.
    """
    def __init__(
        self,
        cols: Optional[List[str]] = None,
        m: float = 10.0,
        n_splits: int = 5,
        noise_std: float = 0.01,
        random_state: int = 42
    ) -> None:
        self.cols = cols
        self.m = m
        self.n_splits = n_splits
        self.noise_std = noise_std
        self.random_state = random_state

    def fit(self, X: Union[pd.DataFrame, np.ndarray], y: Union[pd.Series, np.ndarray]) -> LeakFreeTargetEncoder:
        if isinstance(X, np.ndarray):
            df = pd.DataFrame(X, columns=[f"cat_{i}" for i in range(X.shape[1])])
        else:
            df = X.copy()

        y_arr = np.asarray(y, dtype=np.float64)
        self.target_col_name_ = "_target"
        df[self.target_col_name_] = y_arr

        self.cols_to_encode_ = self.cols if self.cols is not None else [
            c for c in df.columns if c != self.target_col_name_ and (df[c].dtype == "object" or df[c].dtype.name == "category")
        ]

        self.global_mean_: float = float(np.mean(y_arr))
        self.encoding_maps_: Dict[str, Dict[str, float]] = {}

        # Compute full-dataset smoothed lookup maps for test / online inference
        for col in self.cols_to_encode_:
            grouped = df.groupby(col)[self.target_col_name_].agg(["count", "mean"])
            counts = grouped["count"].to_numpy()
            means = grouped["mean"].to_numpy()
            
            # Empirical Bayes m-estimate smoothing
            # S_k = (n_k * mean_k + m * global_mean) / (n_k + m)
            smoothed_values = (counts * means + self.m * self.global_mean_) / (counts + self.m)
            self.encoding_maps_[col] = dict(zip(grouped.index.astype(str), smoothed_values))

        self.is_fitted_ = True
        return self

    def fit_transform(self, X: Union[pd.DataFrame, np.ndarray], y: Union[pd.Series, np.ndarray]) -> pd.DataFrame:
        """
        Executes leak-free Out-of-Fold encoding across K training folds.
        """
        self.fit(X, y)
        df = X.copy() if isinstance(X, pd.DataFrame) else pd.DataFrame(X, columns=[f"cat_{i}" for i in range(X.shape[1])])
        y_arr = np.asarray(y, dtype=np.float64)

        kf = KFold(n_splits=self.n_splits, shuffle=True, random_state=self.random_state)
        rng = np.random.default_rng(self.random_state)

        # Output DataFrame starts as a copy
        oof_df = df.copy()

        for col in self.cols_to_encode_:
            col_oof = np.zeros(len(df), dtype=np.float64)

            for train_idx, val_idx in kf.split(df):
                train_subset = df.iloc[train_idx]
                y_train_subset = y_arr[train_idx]
                val_subset = df.iloc[val_idx]

                # Compute statistics strictly inside the train folds
                fold_global_mean = float(np.mean(y_train_subset))
                grouped = y_train_subset.groupby(train_subset[col]).agg(["count", "mean"]) if isinstance(y_train_subset, pd.Series) else pd.DataFrame({"y": y_train_subset, "c": train_subset[col]}).groupby("c")["y"].agg(["count", "mean"])
                
                counts = grouped["count"].to_dict()
                means = grouped["mean"].to_dict()

                # Vectorized map for holdout fold
                val_categories = val_subset[col].astype(str)
                val_encoded = np.zeros(len(val_subset), dtype=np.float64)

                for i, cat in enumerate(val_categories):
                    if cat in counts:
                        n_k = counts[cat]
                        y_bar_k = means[cat]
                        val_encoded[i] = (n_k * y_bar_k + self.m * fold_global_mean) / (n_k + self.m)
                    else:
                        val_encoded[i] = fold_global_mean

                col_oof[val_idx] = val_encoded

            # Add Gaussian noise regularization during training to prevent tree memorization
            if self.noise_std > 0:
                col_oof += rng.normal(0, self.noise_std, size=len(col_oof))

            oof_df[f"{col}_encoded"] = col_oof

        return oof_df

    def transform(self, X: Union[pd.DataFrame, np.ndarray]) -> pd.DataFrame:
        """
        Inference pass: Maps categories using global learned dictionaries.
        """
        check_is_fitted(self, "is_fitted_")
        df = X.copy() if isinstance(X, pd.DataFrame) else pd.DataFrame(X, columns=[f"cat_{i}" for i in range(X.shape[1])])

        for col in self.cols_to_encode_:
            col_map = self.encoding_maps_[col]
            categories = df[col].astype(str)
            # Map known categories, default to global mean for unseen
            encoded_col = categories.map(col_map).fillna(self.global_mean_).to_numpy(dtype=np.float64)
            df[f"{col}_encoded"] = encoded_col

        return df


class ProductionFeatureHasher(BaseEstimator, TransformerMixin):
    """
    Streaming Feature Hasher implementing MurmurHash3 with Sign Hash preservation.
    Projects high-cardinality nominals into a fixed B-dimensional sparse/dense array.
    """
    def __init__(self, n_features: int = 1048576, seed: int = 42) -> None:
        self.n_features = n_features
        self.seed = seed

    def fit(self, X: Any, y: Optional[Any] = None) -> ProductionFeatureHasher:
        self.is_fitted_ = True
        return self

    def transform(self, string_series: Union[pd.Series, List[str], np.ndarray]) -> np.ndarray:
        check_is_fitted(self, "is_fitted_")
        tokens = [str(x) for x in string_series]
        N = len(tokens)
        
        # We output sparse coordinates (indices, signs)
        indices = np.zeros(N, dtype=np.int64)
        signs = np.zeros(N, dtype=np.float32)

        for i, token in enumerate(tokens):
            # Compute 32-bit MurmurHash3
            h = mmh3.hash(token, self.seed, signed=True)
            # Bucket index: positive modulo
            indices[i] = abs(h) % self.n_features
            # Sign hash: bitwise check on highest bit
            signs[i] = 1.0 if (h >= 0) else -1.0

        return indices, signs


# =====================================================================
# Verification and Target Leakage Diagnostic Test
# =====================================================================
if __name__ == "__main__":
    np.random.seed(42)
    n = 2000

    # Create synthetic merchant transaction dataset
    # 5 high-volume merchants, and 500 rare single-transaction merchants
    merchants = [f"merchant_{i}" for i in range(5)] * 300
    rare_merchants = [f"rare_merchant_{i}" for i in range(500)]
    all_merchants = np.array(merchants + rare_merchants)
    np.random.shuffle(all_merchants)

    # Pure random target (NO correlation with merchant ID)
    # True relationship: fraud probability is purely 5% across all merchants
    y = np.random.binomial(1, 0.05, size=len(all_merchants))

    df = pd.DataFrame({"merchant_id": all_merchants})

    # 1. Naive In-Sample Encoding (Anti-pattern)
    naive_map = y.groupby(df["merchant_id"]).mean() if isinstance(y, pd.Series) else pd.DataFrame({"y": y, "m": df["merchant_id"]}).groupby("m")["y"].mean().to_dict()
    df["naive_encoded"] = df["merchant_id"].map(naive_map)

    # 2. Leak-Free Target Encoding
    encoder = LeakFreeTargetEncoder(m=10.0, n_splits=5, noise_std=0.0, random_state=42)
    oof_transformed = encoder.fit_transform(df[["merchant_id"]], y)

    print("=== Correlation with Ground Truth Target (y) ===")
    print("Naive In-Sample Target Encoding Pearson r:", np.corrcoef(df["naive_encoded"], y)[0, 1])
    print("Leak-Free OOF Target Encoding Pearson r:", np.corrcoef(oof_transformed["merchant_id_encoded"], y)[0, 1])
    print("\nNotice: Naive encoding exhibits artificial correlation (leakage) on pure noise!")
    print("Leak-Free OOF correctly exhibits ~0.0 correlation, preventing model memorization.")
```

### Try It Live (Browser Python)

Compute Out-of-Fold (OOF) Empirical Bayes smoothed target encoding $\frac{n_c \bar{y}_c + m \bar{y}_{\text{global}}}{n_c + m}$ in pure Python. Notice how a rare category (`"VIP_Z"`) shrinks toward the fold's global prior instead of memorizing its own label.

```python
from collections import Counter
import statistics

rows = [("A", 1), ("A", 0), ("A", 1), ("B", 0), ("B", 0), ("VIP_Z", 1)]
m = 2.0  # smoothing weight

for fold in range(2):
    train = [r for i, r in enumerate(rows) if i % 2 != fold]
    val = [r for i, r in enumerate(rows) if i % 2 == fold]
    prior = statistics.mean(y for _, y in train)
    counts = Counter(c for c, _ in train)
    sums = Counter()
    for c, y in train:
        sums[c] += y
    encoded = [
        (cat, round((sums[cat] + m * prior) / (counts[cat] + m), 3))
        for cat, _ in val
    ]
    print(f"Fold {fold} (prior={prior:.3f}) -> {encoded}")
```

---

## 4. Common Pitfalls, Failure Modes & Antipatterns

> [!pitfall]
> **In-sample target encoding or unguarded dictionary lookups in serving.** Fitting target means on the full training set turns $n_k = 1$ categories into exact label copies ($S_i = y_i$), while raw `encoding_dict[key]` lookups throw `KeyError` HTTP 500s on the first unseen merchant or user ID.

### 1. In-Sample Target Encoding Without Cross-Validation
- **The Anti-Pattern:** Fitting target encoding on the complete training set without an out-of-fold partitioning scheme.
- **Mathematical Failure:** For any category with sample count $n=1$, the encoded feature value equals the observation's label ($S_i = y_i$). The model assigns near-infinite weight or pure leaf splits to this feature, memorizing noise and failing completely on holdout datasets.

### 2. High-Cardinality One-Hot Explosion on Tree Architectures
- **The Anti-Pattern:** Running `OneHotEncoder()` on features like `user_zip_code` ($K = 42,000$) before passing into XGBoost or Random Forest.
- **System Failure:** Slices the tabular matrix into $42,000$ sparse binary columns. The tree's greedy split search evaluates each column independently. At each split, the subset $\{x_{\text{zip}} = 1\}$ isolates 3 samples, while $\{x_{\text{zip}} = 0\}$ contains $999,997$ samples. The tree depth explodes, tree training time increases by 200x, and variance spikes.

### 3. Unhandled Unseen Categories at Inference Serving
- **The Anti-Pattern:** Using standard Python dictionaries without default values or missing level fallbacks:
  ```python
  # Crashes with KeyError on unseen production category!
  feature = encoding_dict[request.merchant_id]
  ```
- **System Failure:** The first time a brand-new user or merchant interacts with the system, the microservice raises an unhandled `KeyError`, throwing HTTP 500 errors and breaking online SLAs. Production code must always encapsulate lookups with `.get(key, global_prior)`.

### 4. Hash Collision Degradation with Small Bucket Sizes
- **The Anti-Pattern:** Configuring `FeatureHasher(n_features=100)` on an input stream of $1,000,000$ unique user IDs.
- **Mathematical Failure:** By the Birthday Paradox, the collision probability reaches $99.9\%$ with fewer than 50 categories. When $1,000,000$ IDs are hashed into $100$ buckets, each bucket contains an average of $10,000$ disparate users with contradictory target distributions, canceling out predictive signal and injecting destructive noise.

---

## 5. Senior Technical Interview Questions & Model Answers

### Question 1: Mathematical Proof of In-Sample Target Leakage
**Scenario:** "Formulate mathematically why in-sample mean target encoding causes overfitting on rare categories. Prove why an Out-of-Fold (OOF) cross-validation scheme eliminates this bias."

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
Let $(X_i, Y_i)_{i=1}^N$ be i.i.d. samples. Let $X_i \in \{c_1, \dots, c_K\}$ be a categorical feature, and let $Y_i \in \{0, 1\}$.
Suppose $X_i$ is statistically independent of $Y_i$ (i.e., $P(Y_i = 1 \mid X_i = c) = P(Y_i = 1) = p$).
An ideal feature encoder should produce a constant feature value $S(X_i) = p$, yielding zero mutual information $I(S(X); Y) = 0$.

Now consider the in-sample mean target encoder:
$$\hat{S}_{\text{in}}(X_i) = \frac{1}{N_k} \sum_{j : X_j = X_i} Y_j = \frac{1}{N_k} Y_i + \frac{1}{N_k} \sum_{j \neq i : X_j = X_i} Y_j$$
Where $N_k = \sum_{j=1}^N \mathbb{I}(X_j = X_i)$.

Compute the covariance between the encoded feature and the true target:
$$\operatorname{Cov}(\hat{S}_{\text{in}}(X_i), Y_i) = \operatorname{Cov}\left(\frac{1}{N_k} Y_i + \frac{1}{N_k} \sum_{j \neq i} Y_j, Y_i\right) = \frac{1}{N_k} \operatorname{Var}(Y_i) = \frac{p(1-p)}{N_k} > 0$$

For rare categories where $N_k = 1$:
$$\hat{S}_{\text{in}}(X_i) = Y_i \implies \operatorname{Cov}(\hat{S}_{\text{in}}(X_i), Y_i) = p(1-p)$$
The encoded feature is **identically equal to the target label**. The downstream model achieves zero training loss by simply setting $\hat{Y}_i = \hat{S}(X_i)$, creating catastrophic overfitting.

**Why Out-of-Fold (OOF) Resolves This:**
In an OOF scheme, observation $i$ is assigned to validation fold $\mathcal{F}_{\text{val}}$, and the encoder is fit strictly on $\mathcal{F}_{\text{train}} = \mathcal{D} \setminus \mathcal{F}_{\text{val}}$:
$$\hat{S}_{\text{OOF}}(X_i) = \frac{1}{N_k^{(\text{train})}} \sum_{j \in \mathcal{F}_{\text{train}} : X_j = X_i} Y_j$$
Notice that observation $i \notin \mathcal{F}_{\text{train}}$. 
Because observations are i.i.d., $Y_i$ is conditionally independent of all $\{Y_j\}_{j \in \mathcal{F}_{\text{train}}}$.
Therefore:
$$\operatorname{Cov}(\hat{S}_{\text{OOF}}(X_i), Y_i) = 0$$
The artificial covariance is mathematically zero. The feature cannot leak the observation's own label.

</details>

---

### Question 2: CatBoost Ordered Target Encoding vs Standard Target Encoding
**Scenario:** "Why does CatBoost implement Ordered Target Encoding instead of standard K-fold Out-of-Fold Target Encoding? What theoretical flaw does OOF target encoding exhibit when used inside a gradient boosted decision tree?"

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
While $K$-fold Out-of-Fold (OOF) target encoding eliminates leakage for a single fixed feature matrix, it suffers from **conditional distribution shift** when embedded inside iterative gradient boosting:

```mermaid
flowchart TD
    OOF["K-fold OOF encodings"] --> Shift["Train uses K-1 folds<br/>Test uses all data"]
    Shift --> Variance["Different variance<br/>Train vs test"]
    Variance --> Residuals["Boosting residuals may<br/>correlate with encodings"]
    Residuals --> Overfit["Prediction shift<br/>and overfit"]
```

**Step 2: CatBoost uses ordered target encoding**

```mermaid
flowchart TD
    Perm["Random permutation sigma"] --> Past["Encode x_sigma(t)<br/>using only tau < t"]
    Past --> Residual["Residual stays independent<br/>of current encoding"]
    Residual --> Stable["Reduces prediction shift"]
```

1. **Variance Inconsistency between Train and Test:**
   In $K$-fold OOF, training instances are encoded using $(K-1)/K$ of the data ($N_{\text{eff}} = \frac{K-1}{K}N$). But at test/serving time, the encoding uses $100\%$ of the training data ($N_{\text{eff}} = N$). The empirical variance of the feature in training ($\sigma^2 / N_{\text{eff}}$) is systematically higher than in testing, inducing a distributional mismatch.

2. **Residual Correlation across Boosting Iterations (Prediction Shift):**
   In GBDT, each subsequent tree fits the negative gradient (residual) of the ensemble:
   $$g_i^{(m)} = -\left[\frac{\partial L(y_i, f^{(m-1)}(x_i))}{\partial f^{(m-1)}(x_i)}\right]$$
   If features $x_i$ were constructed using target values $y_j$ from other samples in the training set, the gradients $g_i^{(m)}$ become statistically dependent on the feature values of neighboring points. Over hundreds of boosting iterations, this accumulated covariance causes the ensemble to overfit to specific fold combinations.

3. **CatBoost's Solution:**
   By drawing a fresh random permutation $\sigma$ at each boosting iteration, CatBoost ensures that feature computation satisfies strict causal ordering:
   $$\hat{x}_{\sigma(t)} = g\left(\{y_{\sigma(\tau)}\}_{\tau < t}\right)$$
   The residual at step $t$ is strictly independent of the feature construction at step $t$, completely preventing prediction shift throughout the entire boosting trajectory.

</details>

---

### Question 3: Feature Hashing vs Target Encoding in Real-Time Recommenders
**Scenario:** "You are designing a click-through rate (CTR) prediction engine for an e-commerce platform processing 100,000 queries per second. Two features are `search_query` (50 million distinct strings) and `user_id` (120 million distinct users). Compare Feature Hashing with Target Encoding across memory consumption, latency, cold-start handling, and concept drift."

<details>
<summary>Show Model Answer</summary>

**Model Answer:**

```mermaid
flowchart TD
    Hash["Feature hashing"] --> Memory["O(1) vocabulary memory<br/>No lookup table"]
    Memory --> Cold["Cold start: deterministic bucket"]
    Cold --> Drift["New terms supported<br/>Collision noise remains"]
```

**Step 2: Distributed target encoding trade-offs**

```mermaid
flowchart TD
    Target["Target encoding"] --> Memory["O(K) memory<br/>170M keys about 14 GB"]
    Memory --> Cold["Cold start: global CTR prior"]
    Cold --> Drift["Hourly Flink updates<br/>keep statistics fresh"]
```

| Evaluation Dimension | Feature Hashing (The Hashing Trick) | Smoothed Target Encoding |
| :--- | :--- | :--- |
| **Memory Footprint** | **Optimal ($\mathcal{O}(1)$):** Stores zero vocabulary tables. Memory is determined entirely by the fixed model weight vector (e.g., $B = 2^{20} \approx 1\text{M}$ weights $\approx 4\text{MB}$). | **High ($\mathcal{O}(K)$):** Storing 170M keys with float statistics requires $\approx 14\text{GB}$ of distributed cache memory in Redis/Feast. |
| **Serving Latency** | **Microseconds:** Evaluates `mmh3.hash(string) % B` in C++ in $< 50\text{ns}$. Zero external network round-trips. | **Milliseconds:** Requires network RPC to Redis cluster to retrieve cached CTRs (adds 2-5ms network latency at 100k QPS). |
| **Cold-Start Handling** | Maps unseen strings to existing buckets. However, collisions introduce noise. | Gracefully defaults to the global prior mean $\bar{y}_{\text{global}}$, providing calibrated Bayesian shrinkage. |
| **Concept Drift Adaptability** | Model weights must be incrementally retrained via online gradient descent (e.g., FTRL-Proximal) to adapt to changing word meanings. | Highly agile: A streaming engine (Apache Flink) can update running target statistics ($n_k, \bar{y}_k$) in Redis in real time without retraining the core model weights. |

**Staff Architecture Recommendation:**
Use a **hybrid architecture**:
- Apply **Feature Hashing** ($B = 2^{22}$) for the unbounded `search_query` text tokens directly inside the real-time scoring graph (zero network calls).
- Apply **Target Encoding with Redis lookups** for `user_id` and `merchant_id`, maintained via real-time exponential decay moving averages in Flink.

</details>

---

### Question 4: LightGBM's Native Categorical Histogram Sorting
**Scenario:** "LightGBM can split categorical features natively without one-hot encoding or pre-computed target encoding. Derive the mathematical algorithm it uses to find the optimal categorical partition among $K$ unordered levels in $\mathcal{O}(K \log K)$ time instead of $\mathcal{O}(2^K)$."

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
For an unordered categorical variable with $K$ distinct categories, the number of possible non-empty binary subsets to evaluate as a candidate split is:
$$\sum_{j=1}^{\lfloor K/2 \rfloor} \binom{K}{j} = 2^{K-1} - 1$$
When $K = 50$, $2^{49} \approx 5.6 \times 10^{14}$ candidate splits, making exhaustive brute-force search computationally impossible.

**Fisher's Exact Theorem & LightGBM's Optimization:**
Fisher (1958) proved that for regression with squared error loss, the optimal subset partition of $K$ categories can be found by sorting the categories by their mean target value $\bar{y}_k$, reducing the search space from $2^{K-1}$ to $K-1$.

LightGBM (Ke et al., 2017) generalizes Fisher's theorem to arbitrary gradient-boosted loss functions using first and second-order Taylor approximations:

1. **Accumulate Gradients per Category:**
   For each category $c_k \in \{c_1, \dots, c_K\}$, accumulate the first-order gradients $G_k$ and second-order Hessian terms $H_k$:
   $$G_k = \sum_{i : x_i = c_k} g_i, \quad H_k = \sum_{i : x_i = c_k} h_i$$
   Where $g_i = \nabla_{\hat{y}} L(y_i, \hat{y}_i)$ and $h_i = \nabla_{\hat{y}}^2 L(y_i, \hat{y}_i)$.

2. **Sort Categories by Gradient-to-Hessian Ratio:**
   Compute the Newton-Raphson step value for each category:
   $$r_k = \frac{G_k}{H_k + \lambda}$$
   Sort the $K$ categories in ascending order of their ratio $r_k$:
   $$r_{(1)} \le r_{(2)} \le \dots \le r_{(K)}$$
   This sorting operation executes in $\mathcal{O}(K \log K)$ time.

3. **Linear Scan for Optimal Partition:**
   The search for the optimal subset partition is now reduced to evaluating the $K-1$ linear split thresholds on the sorted sequence:
   $$\text{Left Subset} = \{c_{(1)}, \dots, c_{(j)}\}, \quad \text{Right Subset} = \{c_{(j+1)}, \dots, c_{(K)}\}$$
   For $j \in \{1, \dots, K-1\}$, LightGBM computes the standard split gain:
   $$\Delta \mathcal{G}(j) = \frac{1}{2} \left[ \frac{\left(\sum_{m=1}^j G_{(m)}\right)^2}{\sum_{m=1}^j H_{(m)} + \lambda} + \frac{\left(\sum_{m=j+1}^K G_{(m)}\right)^2}{\sum_{m=j+1}^K H_{(m)} + \lambda} - \frac{G_{\text{total}}^2}{H_{\text{total}} + \lambda} \right]$$
   The split that maximizes $\Delta \mathcal{G}(j)$ is selected.

**Regularization:** LightGBM adds a smoothing prior $l$ and minimum category constraint (`min_data_per_group`, `cat_smooth`) to ensure rare categories with noisy ratios do not cause overfitting.

</details>

---

> [!cheatsheet] Categorical Encoding — Master Cheat Sheet
> ### 1. Encoder Selection by Cardinality & Model
> - **Low ($K < 50$), Linear/Neural:** `OneHotEncoder(drop='first')` for unregularized OLS; keep all $K$ with Ridge/Lasso; `handle_unknown='ignore'` in serving.
> - **Ordered Levels:** `OrdinalEncoder` only when natural monotonic order exists (never on nominal colors/IDs for linear/NN models).
> - **High ($K > 10^3$):** OOF Target Encoding with $m$-estimate smoothing $S_k = \frac{n_k \bar{y}_k + m \bar{y}_{\text{global}}}{n_k + m}$, or CatBoost Ordered Encoding.
> - **Unbounded / Streaming ($K \sim 10^7+$):** Signed Feature Hashing (`FeatureHasher`) with large bucket count $B$.
>
> ### 2. Native Tree Categorical Splits
> - **LightGBM / Fisher's Exact Theorem:** Sorts $K$ categories by gradient-to-Hessian ratio $G_k / (H_k + \lambda)$ to evaluate $K-1$ splits in $\mathcal{O}(K \log K)$ instead of $2^{K-1}-1$.
>
> ### 3. Production Safety Checklist
> - [ ] Compute target encodings strictly Out-of-Fold during training; fit master table on full train for serving
> - [ ] Default unseen serving categories to `global_prior` (never crash with `KeyError`)
> - [ ] Size `FeatureHasher(n_features=B)` well above Birthday Paradox collision threshold
> - [ ] Never one-hot encode $K > 10^4$ columns into a GBDT

---

## Interview questions

> [!interview]
> **Why does in-sample target encoding fail on rare categories, and how do OOF + $m$-estimate smoothing fix it?**  
> In-sample target encoding includes $y_i$ in its own mean $\hat{S}_{\text{in}}(X_i)$, giving $\operatorname{Cov}(\hat{S}_{\text{in}}, Y_i) = \frac{p(1-p)}{N_k} > 0$; when $N_k = 1$, $\hat{S}_{\text{in}} = y_i$ exactly. Out-of-Fold encoding computes means from $K-1$ other folds so $i \notin \mathcal{F}_{\text{train}}$, and $m$-estimate smoothing shrinks small-$n_k$ estimates toward the global prior $\bar{y}_{\text{global}}$.

> [!interview]
> **How does LightGBM split a categorical feature with $K = 50$ levels without evaluating $2^{49} - 1$ subsets?**  
> Generalizing Fisher's Exact Theorem, LightGBM accumulates first- and second-order gradients $(G_k, H_k)$ per category, sorts categories by $G_k / (H_k + \lambda)$ in $\mathcal{O}(K \log K)$ time, and scans only the $K - 1$ linear thresholds along that sorted order.

> [!interview]
> **How does the signed Hashing Trick preserve inner products, and when does it break?**  
> Using a bucket hash $h(s) \in \{0, \dots, B-1\}$ and an independent sign hash $\xi(s) \in \{-1, +1\}$, cross-term collisions have $\mathbb{E}[\xi(s)\xi(t)] = 0$, making $\mathbb{E}[\langle \phi(u), \phi(v) \rangle] = \langle u, v \rangle$ unbiased. It breaks when $B$ is too small (e.g., $B=100$ for $10^6$ IDs), causing high collision variance $\propto 1/B$ and signal cancellation.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Categorical Encoding Quiz](/practice/quiz/ml-fe-categorical-encoding/).

<details>
<summary><strong>1. What is the Dummy Variable Trap in One-Hot Encoding?</strong></summary>

Including all $K$ binary columns alongside an intercept creates exact multicollinearity ($\sum E_{ik} = 1$), making $X^T X$ singular ($\det = 0$) in unregularized OLS. Dropping one reference level (`drop='first'`) or adding $L_2$ regularization resolves it.
</details>

<details>
<summary><strong>2. Why is Ordinal Encoding dangerous for nominal categories like <code>{Red: 0, Green: 1, Blue: 2}</code> in linear models?</strong></summary>

It imposes a false Euclidean metric assuming `Blue - Green == Green - Red` and `Average(Red, Blue) == Green`, distorting linear hyperplanes.
</details>

<details>
<summary><strong>3. In the $m$-estimate smoothing formula $S_k = \frac{n_k \bar{y}_k + m \bar{y}_{\text{global}}}{n_k + m}$, what happens when $n_k = 0$ (unseen category)?</strong></summary>

$S_k$ reduces cleanly to the global training prior $\bar{y}_{\text{global}}$, preventing `KeyError` crashes and wild extrapolation.
</details>

<details>
<summary><strong>4. How does CatBoost's Ordered Target Encoding prevent target leakage across boosting iterations?</strong></summary>

It orders rows by random permutations $\sigma$ and encodes row $\sigma(t)$ using only target labels from preceding rows $\tau < t$, breaking the correlation between a row's feature and its own label.
</details>

<details>
<summary><strong>5. Why does Feature Hashing include a separate sign hash $\xi(s) \in \{-1, +1\}$?</strong></summary>

So that colliding distinct tokens cancel out in expectation ($\mathbb{E}[\xi(s)\xi(t)] = 0$), keeping the inner product estimator unbiased.
</details>

<details>
<summary><strong>6. Why should you avoid One-Hot Encoding a 42,000-level ZIP code column before training XGBoost or Random Forest?</strong></summary>

It creates 42,000 sparse columns with tiny isolated splits ($1$ vs $K-1$), exploding training time, deepening trees, and increasing leaf variance.
</details>

---

## Summary

- **Match encoding to cardinality and model family:** Use `OneHotEncoder(handle_unknown="ignore")` for low-cardinality linear/neural inputs, `OrdinalEncoder` only when natural order exists, and smoothed target encoding for high-cardinality tabular features.
- **Never let a row's label enter its own feature:** Batch target encoding must use Out-of-Fold (OOF) splits plus Empirical Bayes smoothing ($m$) so rare categories shrink safely toward the global mean.
- **Streaming and unbounded vocabularies:** Use CatBoost-style ordered permutations for sequential logs, or the signed hashing trick (`FeatureHasher`) when category cardinality is unbounded and zero vocabulary RAM is required.
- **Drop collinear dummies when unregularized:** Use `drop="first"` in unpenalized OLS to avoid the dummy variable trap, but keep full one-hot columns under $L_1/L_2$ regularization.
- **Up next:** In Module 03, we move beyond static columns to text (TF-IDF, n-grams) and temporal features (shifted lags, rolling windows, and cyclical $\sin/\cos$ encodings).
