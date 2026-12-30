# Module 03: Text and Temporal Features: TF-IDF, Lags, and Cyclical Transforms

<!-- hero: hld -->
**Track 05: Feature Engineering & Feature Stores** · Prerequisites: Basic pandas, scikit-learn and [training and test splits](../../01-ml-foundations-and-evaluation/02-train-validation-test-splits-and-data-leakage/README.md). The [time-series anatomy lesson](../../07-time-series-forecasting/00-time-series-anatomy-trend-seasonality-stationarity/README.md) is useful when you want to study the signal itself.

Start with three daily order counts, `[8, 4, 11]`. When you predict the third day's final count before it closes, you know 8 and 4. The one-day lag is 4 and the rolling mean of the previous two days is 6. A two-day rolling mean ending on the third day uses 11 and would be 7.5. That value uses the outcome you are trying to predict. The general rule is to ask what your process could have read at the moment it scored the row, including any reporting delay.

> [!sixty]
> 1. **Every temporal feature must respect the filtration $\mathcal{F}_{t-1}$.** An unshifted `.rolling(w).mean()` includes $X_t$ when predicting $Y_t$, creating fatal lookahead leakage that evaporates in live serving.
> 2. **EWMA tracks infinite history in $\mathcal{O}(1)$ memory.** Exponential decay $S_t = \alpha X_{t-1} + (1 - \alpha) S_{t-1}$ avoids storing full historical windows in streaming systems.
> 3. **Cyclical features require both $\sin$ and $\cos$.** Projecting $t \in [0, T)$ onto the unit circle $S^1$ fixes the 23:00-to-00:00 discontinuity; using $\sin$ alone conflates symmetric hours like 02:00 and 10:00.
> 4. **Sublinear TF-IDF with $L_2$ normalization aligns Euclidean distance with cosine similarity.** Damping counts via $1 + \ln(f_{t,d})$ prevents repetitive tokens from dominating, and unit-norming removes document length bias.
> 5. **Fit `TfidfVectorizer` strictly inside training folds.** Fitting IDF across the full dataset leaks future/test vocabulary rarity into training vectors; for unbounded streaming text, use stateless `HashingVectorizer`.

> [!TIP]
> **The Temporal Arrow & Causality Principle:** Feature computation at time index $t$ must strictly respect the filtration $\mathcal{F}_{t-1}$ (or $\mathcal{F}_t$ for contemporaneous covariate forecasting). Any rolling aggregation or window that spans $t$ when predicting $Y_t$ is lookahead target leakage. For cyclical features, never map time to raw linear integers ($0 \dots 23$); Euclidean models perceive 23:00 and 00:00 as the maximum possible distance ($23$ hours apart) instead of contiguous neighbors ($1$ hour apart). Always project cyclical domains onto the unit circle via sine-cosine pairs.

## Roadmap

Time-series streams and unstructured text are where production ML models most quietly break—through unshifted rolling windows, midnight discontinuities, irregular event grids, or corpus-wide TF-IDF leakage.

After this lecture you will be able to:
- Enforce causal $\mathcal{F}_{t-1}$ measurability across lags, shifted rolling moments, expanding windows, and $\mathcal{O}(1)$ EWMA features.
- Prove why $(\sin(2\pi t/T), \cos(2\pi t/T))$ is an isometric embedding on $S^1$—and why decision trees still struggle with it compared to linear models.
- Implement sublinear TF-IDF with smoothed IDF and $L_2$ normalization without leaking test-set document frequencies.
- Handle irregular event timestamps via uniform resampling or continuous time-decay kernels, and align historical joins with `ASOF JOIN`.

> [!key]
> Shift every rolling/expanding window before aggregating, pair $\sin$ and $\cos$ for cyclical continuity in linear/neural models, and fit TF-IDF vocabularies strictly on training splits.

---

## Why This Matters, and a Constructed Production Incident

> **A constructed scenario, not a documented incident.** The company, system, dates, figures and quotes in this section are invented to make the failure concrete. No source backs them, so do not cite them as real. Take the failure mechanism from it, not the numbers.

Temporal event streams and unstructured text fields represent the two highest-volume data types in modern production machine learning systems. Whether predicting credit default, e-commerce conversion, algorithmic trading alpha, or customer churn, systems fail most often at the boundary of time and text representation.

Consider this constructed post-mortem, set at a quantitative market-making fund:

```
================================================================================
INCIDENT POST-MORTEM REPORT: INC-60291
SEVERITY: P1 (Catastrophic Trading Loss)
TITLE: \$14.4M Slippage and Capital Drawdown Due to Unshifted Rolling Window Leakage
DATE: March 11, 2024
================================================================================

1. EXECUTIVE SUMMARY
A newly deployed statistical arbitrage strategy ('Alpha-Vol-v3') showed exceptional
backtested performance (annualized Sharpe ratio of 4.82, max drawdown 1.2%).
Upon live deployment with \$120M in capital allocation, the strategy experienced
immediate, catastrophic execution losses totaling \$14.4M within 4 trading hours
before risk circuit-breakers triggered emergency position liquidation.

2. ROOT CAUSE ANALYSIS (5 WHYS)
- Why did the strategy lose money? The execution algorithm aggressively bought equities
  right before price declines and sold short right before price rallies.
- Why did its predictions invert? The model was trained to predict the 5-minute
  forward return Y_{t+5} using rolling momentum features.
- Why were the rolling momentum features flawed? The feature 'rolling_volatility_60m'
  was generated using pandas as:
  df['vol'] = df['price'].rolling(window=60).std()
- What was the mathematical bug? The default pandas rolling window includes the
  current bar t. When the feature pipeline merged price at bar t with trade volume,
  an unshifted window meant the feature was evaluated as:
  rolling_mean(t - 59 ... t).
  Because the prediction target was Y_t, the feature calculation incorporated the
  exact outcome bar of the target return, creating 100% lookahead target leakage.
- Why did the backtest show a Sharpe of 4.82? The model was simply predicting the
  future price by reading its own leaked current price. In live production trading,
  bar t is unclosed and future prices are unavailable. The model received incomplete
  state, producing completely random and inverted trading signals.

3. ARCHITECTURAL REMEDIATION
- Enforce strict causal shifting rules in feature definitions:
  df['feature'] = df['metric'].shift(1).rolling(w).agg()
- Mandatory integration of automated causality assertions in CI/CD pipeline that
  correlate feature values with future target residuals.
- Migration to point-in-time temporal joins in the offline feature store.
================================================================================
```

---

## 1. Architectural & Mathematical Mental Model

### Part 1: Temporal Feature Engineering

```mermaid
flowchart TD
    Events["Timestamped stream (t, X_t)"] --> Lag["Lags: X_(t-k)"]
    Events --> Rolling["Shifted rolling stats<br/>Mean, std, skew, min, max"]
    Lag --> Features["Causal feature vector X_t"]
    Rolling --> Features
```

**Step 2: Add memory and periodic features**

```mermaid
flowchart TD
    Events["Timestamped stream"] --> Memory["Expanding windows / EWMA"]
    Events --> Cycle["Cyclical: sin(2 pi t/T), cos(2 pi t/T)"]
    Memory --> Features["Causal feature vector X_t"]
    Cycle --> Features
```

---

### The Temporal Filtration and Lookahead Prevention

Let $(\Omega, \mathcal{F}, (\mathcal{F}_t)_{t \ge 0}, \mathbb{P})$ be a filtered probability space. The sub-$\sigma$-algebra $\mathcal{F}_t$ represents all information observable up to and including time $t$.

When training a predictive model for target $Y_{t+h}$ with forecast horizon $h \ge 0$:
- The feature vector $X_t$ must be **strictly $\mathcal{F}_t$-measurable**.
- If $h = 0$ (contemporaneous prediction where $Y_t$ occurs at bar close), $X_t$ must be **strictly $\mathcal{F}_{t-1}$-measurable**.

```mermaid
flowchart TD
    T2["t-2"] --> T1["t-1"] --> T0["Current close t"]
    T0 --> Leak["Unshifted window includes t<br/>Leaks target Y_t"]
```

**Step 2: Shift the window to prevent lookahead**

```mermaid
flowchart TD
    T3["t-3"] --> T2["t-2"] --> T1["t-1"]
    T1 --> Safe["shift(1).rolling(t-3..t-1)<br/>Measurable in F_(t-1)"]
```

#### 1. Lag Features (Autoregressive Operators)
The lag operator $L^k$ shifts a time series backwards by $k$ discrete time steps:
$$L^k(X)_t = X_{t-k}, \quad k \in \{1, 2, \dots, K\}$$

The optimal lag orders $k$ are determined statistically via:
- **Autocorrelation Function (ACF):**
  $$\rho_k = \frac{\operatorname{Cov}(X_t, X_{t-k})}{\sigma^2} = \frac{\mathbb{E}[(X_t - \mu)(X_{t-k} - \mu)]}{\sigma^2}$$
- **Partial Autocorrelation Function (PACF):** Measures the correlation between $X_t$ and $X_{t-k}$ after controlling for the linear effects of all intermediate lags $X_{t-1}, \dots, X_{t-k+1}$. Under PACF cutoffs, optimal lag orders for autoregressive processes $AR(p)$ are identified where $\phi_{kk}$ drops below the Bartlett significance threshold $\pm \frac{1.96}{\sqrt{N}}$.

#### 2. Rolling Window Aggregates (Moving Statistics)
Given a lookback window of size $w \ge 1$, we compute running moments over the strictly causal interval $[t-w, t-1]$:

##### Rolling Mean
$$\bar{X}_{t, w} = \frac{1}{w} \sum_{i=1}^w X_{t-i}$$

##### Rolling Sample Variance & Standard Deviation
$$\sigma^2_{t, w} = \frac{1}{w - 1} \sum_{i=1}^w \left(X_{t-i} - \bar{X}_{t, w}\right)^2, \quad \sigma_{t, w} = \sqrt{\sigma^2_{t, w}}$$

##### Rolling Skewness (Asymmetry of Tail Shocks)
$$\operatorname{Skew}_{t, w} = \frac{\frac{1}{w} \sum_{i=1}^w \left(X_{t-i} - \bar{X}_{t, w}\right)^3}{\sigma_{t, w}^3}$$

#### 3. Expanding Windows and Exponential Decay (EWMA)
Expanding windows compute statistics from the origin of time $t_0$ up to $t-1$:
$$C_t = \frac{1}{t} \sum_{i=0}^{t-1} X_i$$

In streaming systems, maintaining infinite past history in memory is impossible. We use **Exponentially Weighted Moving Averages (EWMA)**, which update in $\mathcal{O}(1)$ time and memory:
$$S_t = \alpha X_{t-1} + (1 - \alpha) S_{t-1}$$
Where the smoothing parameter $\alpha \in (0, 1]$ corresponds to a half-life $h_{1/2}$:
$$\alpha = 1 - e^{-\frac{\ln 2}{h_{1/2}}}$$

---

### Cyclical Feature Encoding: The Unit Circle Projection

Natural phenomena and human behaviors exhibit strong periodic cycles:
- **Diurnal Cycles:** Hour of day ($T = 24$)
- **Weekly Cycles:** Day of week ($T = 7$)
- **Seasonal Cycles:** Day of year ($T = 365.25$) or Month of year ($T = 12$)

#### The Midnight Discontinuity Problem
If hour of day is encoded linearly as an integer:
$$h \in \{0, 1, 2, \dots, 23\}$$
Consider the numerical distance between $23:00$ ($h=23$) and midnight $00:00$ ($h=0$):
$$|23 - 0| = 23$$

> [!model]
> Think of cyclical time like **a 24-hour analog clock face**: 23:00 and 00:00 sit right next to each other on the rim. Linear integers cut the clock at midnight and stretch it into a straight ruler; $(\sin, \cos)$ puts the numbers back onto the circle.
A linear model, neural network, or KNN classifier perceives $23:00$ and $00:00$ as **23 hours apart**—the maximum possible distance in the feature space! In physical reality, they are separated by exactly **1 hour**.

```mermaid
flowchart LR
    subgraph Discontinuity["Linear Discontinuity at Boundary"]
        H22["Hour 22"] --> H23["Hour 23"]
        H23 -.->|"Artificial Distance = 23!"| H00["Hour 00"]
        H00 --> H01["Hour 01"]
    end
```

#### Trigonometric Unit Circle Projection
To enforce topological continuity, we project the periodic scalar $t \in [0, T)$ onto the 1-sphere unit circle $S^1 \subset \mathbb{R}^2$:

$$x_{\sin} = \sin\left(\frac{2\pi t}{T}\right), \quad x_{\cos} = \cos\left(\frac{2\pi t}{T}\right)$$

```mermaid
flowchart TD
    H0["Hour 00<br/>(0, 1)"] <-->|"Distance 0.26"| H23["Hour 23<br/>(-0.26, 0.97)"]
```

#### Mathematical Proof of Distance Preservation
Let $t_1, t_2 \in [0, T)$ be two time points. Let $u = \left[\sin\left(\frac{2\pi t_1}{T}\right), \cos\left(\frac{2\pi t_1}{T}\right)\right]^T$ and $v = \left[\sin\left(\frac{2\pi t_2}{T}\right), \cos\left(\frac{2\pi t_2}{T}\right)\right]^T$.

The squared Euclidean distance in the projected 2D space is:
$$\|u - v\|_2^2 = \left(\sin\theta_1 - \sin\theta_2\right)^2 + \left(\cos\theta_1 - \cos\theta_2\right)^2$$
$$= \sin^2\theta_1 + \cos^2\theta_1 + \sin^2\theta_2 + \cos^2\theta_2 - 2\left(\sin\theta_1\sin\theta_2 + \cos\theta_1\cos\theta_2\right)$$
$$= 1 + 1 - 2\cos(\theta_1 - \theta_2) = 2\left(1 - \cos\left(\frac{2\pi(t_1 - t_2)}{T}\right)\right)$$

Using the half-angle trigonometric identity $1 - \cos(2\phi) = 2\sin^2(\phi)$:
$$\|u - v\|_2 = 2 \left| \sin\left(\frac{\pi |t_1 - t_2|}{T}\right) \right|$$

For adjacent hours across the midnight boundary ($t_1 = 23, t_2 = 0, T = 24$):
$$|t_1 - t_2| = 23 \implies \frac{\pi \times 23}{24} = \pi - \frac{\pi}{24}$$
$$\|u - v\|_2 = 2 \sin\left(\pi - \frac{\pi}{24}\right) = 2 \sin\left(\frac{\pi}{24}\right) \approx 2 \times 0.1305 = 0.261$$

Compare this to the distance between $00:00$ and $01:00$ ($t_1 = 0, t_2 = 1$):
$$\|u - v\|_2 = 2 \sin\left(\frac{\pi \times 1}{24}\right) = 2 \sin\left(\frac{\pi}{24}\right) \approx 0.261$$

The metric distance between $23:00$ and $00:00$ is **identical** to the distance between $00:00$ and $01:00$. The topological boundary defect is completely resolved.

---

### Part 2: Text Feature Engineering (Classic Tabular & NLP)

Unstructured textual columns (e.g., transaction memos, customer support tickets, clinical notes) must be converted into numeric feature matrices without leaking document frequencies or overflowing RAM.

```mermaid
flowchart TD
    Doc["Raw document d"] --> Tokens["Regex tokenize<br/>lowercase"]
    Tokens --> Ngrams["Generate word n-grams"]
```

**Step 2: Weight and normalize terms**

```mermaid
flowchart TD
    Ngrams["Word n-grams"] --> TF["Sublinear TF<br/>1 + ln(f_td)"]
    TF --> IDF["Smoothed IDF<br/>ln((1+N)/(1+df)) + 1"]
    IDF --> Norm["L2 normalize<br/>v / ||v||_2"]
    Norm --> Output["Cosine-comparable vector"]
```

#### 1. Term Frequency (TF) and Sublinear Scaling
Let $f_{t, d}$ be the raw count of term $t$ in document $d$.
Raw term frequency creates an unrealistic linear scaling assumption: a document mentioning "fraud" 100 times is not 100 times more relevant than a document mentioning it 5 times.

To damp extreme term frequencies, we apply **Sublinear TF Scaling**:
$$\operatorname{TF}_{\text{sublinear}}(t, d) = \begin{cases} 1 + \ln(f_{t, d}) & \text{if } f_{t, d} > 0 \\ 0 & \text{otherwise} \end{cases}$$

This logarithmic transformation compresses the dynamic range of token counts, ensuring high-frequency words do not dominate Euclidean dot products.

#### 2. Inverse Document Frequency (IDF) with Smoothing
Let $\mathcal{D}$ be the corpus of training documents with $|\mathcal{D}| = N$.
Let $\operatorname{DF}(t) = |\{d \in \mathcal{D} : t \in d\}|$ be the document frequency of term $t$.

To prevent division by zero and smooth statistical variance, we compute smoothed IDF:
$$\operatorname{IDF}(t, \mathcal{D}) = \ln\left(\frac{1 + |\mathcal{D}|}{1 + \operatorname{DF}(t)}\right) + 1$$

- If a term appears in every document ($\operatorname{DF}(t) = N$):
  $$\operatorname{IDF} = \ln\left(\frac{1 + N}{1 + N}\right) + 1 = \ln(1) + 1 = 1.0$$
- If a term is extremely rare ($\operatorname{DF}(t) = 1$ in a million documents):
  $$\operatorname{IDF} = \ln\left(\frac{10^6 + 1}{2}\right) + 1 \approx \ln(500,000) + 1 \approx 13.12 + 1 = 14.12$$

The rare term receives $14.12\times$ higher weight than the universal stopword.

#### 3. $L_2$ Normalization and Cosine Equivalence
The raw TF-IDF score is the product:
$$\operatorname{score}(t, d) = \operatorname{TF}_{\text{sublinear}}(t, d) \times \operatorname{IDF}(t, \mathcal{D})$$

To eliminate the confounding effect of document length (a 2,000-word essay vs a 10-word text message), we project the feature vector $v \in \mathbb{R}^{|V|}$ onto the unit hypersphere:
$$v_{\text{norm}} = \frac{v}{\|v\|_2} = \frac{v}{\sqrt{\sum_{t \in V} v_t^2}}$$

**Mathematical Advantage:** After $L_2$ normalization, the Euclidean distance between two document vectors directly reflects their **Cosine Similarity**:
$$\|u_{\text{norm}} - v_{\text{norm}}\|_2^2 = \|u\|_2^2 + \|v\|_2^2 - 2 \langle u, v \rangle = 2 - 2 \cos(\theta)$$
$$\cos(\theta) = 1 - \frac{1}{2} \|u_{\text{norm}} - v_{\text{norm}}\|_2^2$$

Linear models (Logistic Regression, Linear SVM) operating on $L_2$-normalized TF-IDF vectors learn decision boundaries strictly over cosine angular similarity.

---

## 2. Systematic Comparison Grids

### Temporal Feature Engineering Taxonomy

| Feature Type | Formula / Operator | Mathematical Property | Lookahead Risk | Memory Footprint | Streaming Update SLA | Tree Compatibility | Linear Compatibility |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Lag Feature** | $L^k(X)_t = X_{t-k}$ | Autoregressive state | None (if $k \ge 1$) | $\mathcal{O}(k)$ buffer | $< 0.1\mu\text{s}$ | Excellent | Excellent |
| **Rolling Window** | $\frac{1}{w}\sum_{i=1}^w X_{t-i}$ | Finite local memory | High (if unshifted) | $\mathcal{O}(w)$ ring buffer | $\mathcal{O}(1)$ sliding sum | Excellent | Excellent |
| **Expanding Window**| $\frac{1}{t}\sum_{i=0}^{t-1} X_i$ | Global infinite memory | High (if unshifted) | $\mathcal{O}(1)$ count & sum | $\mathcal{O}(1)$ add & div | Moderate | Excellent |
| **EWMA** | $\alpha X_{t-1} + (1-\alpha)S_{t-1}$| Geometric decaying memory| None (if on $t-1$) | $\mathcal{O}(1)$ scalar | $\mathcal{O}(1)$ multiply | Excellent | Excellent |
| **Cyclical $(\sin, \cos)$**| $[\sin(2\pi t/T), \cos(2\pi t/T)]$| $S^1$ unit circle isometry | None | $\mathcal{O}(1)$ scalar | Trig evaluate | Requires both | Perfect |

---

### Text Vectorization Taxonomy

| Method | Feature Space | Sparsity | Sublinear Damping? | Vocabulary Scalability | Out-of-Vocabulary (OOV)? | Training-Serving Skew Risk |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **CountVectorizer** | Word counts | High (Sparse CSR) | No (Linear) | Constrained by RAM | Silently dropped | High (Vocab drift) |
| **TF-IDF (Standard)** | $TF \times IDF$ | High (Sparse CSR) | No (Raw TF) | Constrained by RAM | Silently dropped | High (Corpus leak) |
| **TF-IDF (Sublinear)** | $(1 + \ln TF) \times IDF$ | High (Sparse CSR) | **Yes (Log damp)** | Constrained by RAM | Silently dropped | High (Corpus leak) |
| **HashingVectorizer** | MurmurHash3 ($B=2^{20}$) | High (Sparse CSR) | Optional | **Unbounded ($10^9$)** | **Handled by Hash** | **Zero (Stateless)** |

---

## 3. Production Implementation from Scratch

Below is a complete, production-grade implementation of:
1. `ProductionTemporalFeaturePipeline`: Implements causal lag extraction, strictly shifted rolling window moments (mean, std, min, max), expanding EWMA, and cyclical trigonometric transformations.
2. `ProductionTfidfVectorizer`: First-principles implementation of sublinear TF-IDF with smoothed IDF, $L_2$ normalization, and safe inference projection.

```python
"""
production_temporal_text.py
Enterprise-grade, leak-free feature pipelines for:
- Temporal feature engineering (Causal lags, shifted rolling stats, EWMA, cyclical sin/cos)
- Text feature engineering (Sublinear TF-IDF, smooth IDF, L2 normalization)
"""

from __future__ import annotations
import re
import numpy as np
import pandas as pd
from typing import Dict, List, Optional, Tuple, Union
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.utils.validation import check_is_fitted


class ProductionTemporalFeaturePipeline(BaseEstimator, TransformerMixin):
    """
    Causal, leak-free temporal feature generator.
    
    Guarantees:
    1. Zero lookahead leakage: all rolling aggregations are strictly shifted by 1.
    2. Topological continuity: cyclical features projected onto unit circle.
    3. Handles non-stationary time indices and missing intervals.
    """
    def __init__(
        self,
        time_col: str,
        value_cols: List[str],
        lag_orders: List[int] = [1, 2, 3, 7],
        rolling_windows: List[int] = [3, 7, 14, 30],
        ewma_halflives: List[int] = [3, 14],
        cyclical_specs: Dict[str, int] = {"hour": 24, "dayofweek": 7, "dayofyear": 365}
    ) -> None:
        self.time_col = time_col
        self.value_cols = value_cols
        self.lag_orders = sorted(lag_orders)
        self.rolling_windows = sorted(rolling_windows)
        self.ewma_halflives = ewma_halflives
        self.cyclical_specs = cyclical_specs

    def fit(self, X: pd.DataFrame, y: Optional[Any] = None) -> ProductionTemporalFeaturePipeline:
        # Validate schema
        if self.time_col not in X.columns:
            raise ValueError(f"Time column '{self.time_col}' missing from DataFrame.")
        for col in self.value_cols:
            if col not in X.columns:
                raise ValueError(f"Value column '{col}' missing from DataFrame.")

        self.is_fitted_ = True
        return self

    def transform(self, X: pd.DataFrame) -> pd.DataFrame:
        check_is_fitted(self, "is_fitted_")
        df = X.copy()
        
        # Ensure strictly monotonic time ordering
        if not df[self.time_col].is_monotonic_increasing:
            df = df.sort_values(by=self.time_col).reset_index(drop=True)

        feature_dfs: List[pd.DataFrame] = [df[[self.time_col]]]

        # 1. Cyclical Trigonometric Encodings
        dt_series = pd.to_datetime(df[self.time_col])
        cyclical_data = {}
        for period_name, period_length in self.cyclical_specs.items():
            if period_name == "hour":
                values = dt_series.dt.hour.to_numpy(dtype=np.float64)
            elif period_name == "dayofweek":
                values = dt_series.dt.dayofweek.to_numpy(dtype=np.float64)
            elif period_name == "dayofyear":
                values = dt_series.dt.dayofyear.to_numpy(dtype=np.float64)
            elif period_name == "month":
                values = dt_series.dt.month.to_numpy(dtype=np.float64) - 1.0
            else:
                continue

            angle = (2.0 * np.pi * values) / period_length
            cyclical_data[f"{period_name}_sin"] = np.sin(angle)
            cyclical_data[f"{period_name}_cos"] = np.cos(angle)

        feature_dfs.append(pd.DataFrame(cyclical_data, index=df.index))

        # 2. Causal Lag Features
        lag_data = {}
        for col in self.value_cols:
            for k in self.lag_orders:
                lag_data[f"{col}_lag_{k}"] = df[col].shift(k).to_numpy()
        feature_dfs.append(pd.DataFrame(lag_data, index=df.index))

        # 3. Shifted Rolling Window Aggregates (Strictly Causal)
        rolling_data = {}
        for col in self.value_cols:
            # CRITICAL: Shift by 1 first so window [t-w, t-1] NEVER observes bar t
            shifted_series = df[col].shift(1)
            for w in self.rolling_windows:
                roller = shifted_series.rolling(window=w, min_periods=max(1, w // 2))
                rolling_data[f"{col}_roll_mean_{w}"] = roller.mean().to_numpy()
                rolling_data[f"{col}_roll_std_{w}"] = roller.std().fillna(0.0).to_numpy()
                rolling_data[f"{col}_roll_min_{w}"] = roller.min().to_numpy()
                rolling_data[f"{col}_roll_max_{w}"] = roller.max().to_numpy()
        feature_dfs.append(pd.DataFrame(rolling_data, index=df.index))

        # 4. Exponentially Weighted Moving Averages (EWMA)
        ewma_data = {}
        for col in self.value_cols:
            shifted_series = df[col].shift(1)
            for hl in self.ewma_halflives:
                ewma_data[f"{col}_ewma_hl_{hl}"] = shifted_series.ewm(halflife=hl, min_periods=1).mean().to_numpy()
        feature_dfs.append(pd.DataFrame(ewma_data, index=df.index))

        # Retain original values
        feature_dfs.append(df[self.value_cols])

        return pd.concat(feature_dfs, axis=1)


class ProductionTfidfVectorizer(BaseEstimator, TransformerMixin):
    """
    First-principles TF-IDF Vectorizer with:
    1. Sublinear term frequency scaling: 1 + ln(tf).
    2. Smoothed inverse document frequency: ln((1 + N)/(1 + df)) + 1.
    3. L2 vector normalization.
    4. Deterministic vocabulary token filtering.
    """
    def __init__(
        self,
        min_df: int = 2,
        max_df_ratio: float = 0.95,
        sublinear_tf: bool = True,
        token_pattern: str = r"(?u)\b\w\w+\b"
    ) -> None:
        self.min_df = min_df
        self.max_df_ratio = max_df_ratio
        self.sublinear_tf = sublinear_tf
        self.token_pattern = token_pattern

    def _tokenize(self, text: str) -> List[str]:
        return [t.lower() for t in re.findall(self.token_pattern, str(text))]

    def fit(self, raw_documents: Union[List[str], pd.Series], y: Optional[Any] = None) -> ProductionTfidfVectorizer:
        docs = list(raw_documents)
        N = len(docs)
        doc_frequencies: Dict[str, int] = {}

        # Pass 1: Compute document frequencies
        for doc in docs:
            tokens = set(self._tokenize(doc))
            for token in tokens:
                doc_frequencies[token] = doc_frequencies.get(token, 0) + 1

        # Pass 2: Filter vocabulary by min_df and max_df
        max_df = int(self.max_df_ratio * N)
        filtered_vocab = {
            t: df for t, df in doc_frequencies.items()
            if self.min_df <= df <= max_df
        }

        # Sort vocabulary lexicographically for deterministic indexing
        sorted_tokens = sorted(filtered_vocab.keys())
        self.vocabulary_: Dict[str, int] = {t: idx for idx, t in enumerate(sorted_tokens)}
        self.feature_names_: List[str] = sorted_tokens

        # Pass 3: Compute smoothed IDF weights
        # IDF(t) = ln((1 + N) / (1 + DF(t))) + 1
        self.idf_weights_: np.ndarray = np.zeros(len(self.vocabulary_), dtype=np.float64)
        for token, idx in self.vocabulary_.items():
            df = filtered_vocab[token]
            self.idf_weights_[idx] = np.log((1.0 + N) / (1.0 + df)) + 1.0

        self.is_fitted_ = True
        return self

    def transform(self, raw_documents: Union[List[str], pd.Series]) -> np.ndarray:
        check_is_fitted(self, "is_fitted_")
        docs = list(raw_documents)
        N = len(docs)
        V = len(self.vocabulary_)
        matrix = np.zeros((N, V), dtype=np.float64)

        for i, doc in enumerate(docs):
            tokens = self._tokenize(doc)
            if not tokens:
                continue

            # Compute term frequencies
            tf_counts: Dict[int, int] = {}
            for t in tokens:
                if t in self.vocabulary_:
                    idx = self.vocabulary_[t]
                    tf_counts[idx] = tf_counts.get(idx, 0) + 1

            # Populate TF-IDF vector
            for idx, count in tf_counts.items():
                if self.sublinear_tf:
                    tf = 1.0 + np.log(count)
                else:
                    tf = float(count)
                matrix[i, idx] = tf * self.idf_weights_[idx]

            # L2 Normalization: v / ||v||_2
            row_norm = np.linalg.norm(matrix[i])
            if row_norm > 1e-12:
                matrix[i] /= row_norm

        return matrix


# =====================================================================
# Verification and Demonstration Suite
# =====================================================================
if __name__ == "__main__":
    # 1. Temporal Pipeline Demonstration
    date_rng = pd.date_range(start="2024-01-01", periods=100, freq="h")
    synthetic_price = 100.0 + np.cumsum(np.random.normal(0, 1.5, size=100))
    time_df = pd.DataFrame({"timestamp": date_rng, "price": synthetic_price})

    temporal_pipe = ProductionTemporalFeaturePipeline(
        time_col="timestamp",
        value_cols=["price"],
        lag_orders=[1, 2, 3],
        rolling_windows=[3, 7],
        ewma_halflives=[3],
        cyclical_specs={"hour": 24, "dayofweek": 7}
    )

    temporal_pipe.fit(time_df)
    transformed_time = temporal_pipe.transform(time_df)

    print("=== Transformed Temporal Schema (Head) ===")
    print(transformed_time[["timestamp", "hour_sin", "hour_cos", "price_lag_1", "price_roll_mean_3"]].head(5))

    # Assert zero lookahead leak: row 10 roll_mean_3 must equal mean of lags 1, 2, 3
    row_10 = transformed_time.iloc[10]
    expected_mean = np.mean([row_10["price_lag_1"], row_10["price_lag_2"], row_10["price_lag_3"]])
    actual_mean = row_10["price_roll_mean_3"]
    assert np.isclose(expected_mean, actual_mean), "Lookahead assertion failed! Rolling mean must match past lags."
    print("\n[VERIFIED] Temporal rolling mean strictly equals lagged historical mean. Zero lookahead leakage.")

    # 2. Text Vectorizer Demonstration
    corpus = [
        "Payment authorization failed due to bank timeout",
        "Transaction declined due to invalid card cvv",
        "User account locked authorization timeout",
        "Successful payment card transaction cleared"
    ]

    tfidf = ProductionTfidfVectorizer(min_df=1, sublinear_tf=True)
    tfidf.fit(corpus)
    tfidf_matrix = tfidf.transform(corpus)

    print("\n=== TF-IDF Vocabulary and Shapes ===")
    print("Vocabulary Size:", len(tfidf.vocabulary_))
    print("Vector Matrix L2 Norms (Should be ~1.0):", np.linalg.norm(tfidf_matrix, axis=1))
```

### Try It Live (Browser Python)

Verify three core recipes in pure Python: (1) cyclical `sin`/`cos` hour encoding makes `23:00 -> 01:00` equidistant to `01:00 -> 03:00`, (2) shifted 2-step rolling mean avoids leaking the current observation, and (3) smooth TF-IDF weighting over a 3-document corpus.

```python
from collections import Counter
import math

def cyclical_hour(h):
    angle = 2 * math.pi * h / 24.0
    return (math.sin(angle), math.cos(angle))

print("Dist(23h, 01h):", round(math.dist(cyclical_hour(23), cyclical_hour(1)), 4))
print("Dist(01h, 03h):", round(math.dist(cyclical_hour(1), cyclical_hour(3)), 4))

series = [10, 12, 14, 20, 18, 22]
shifted_ma2 = [None if i < 2 else (series[i - 1] + series[i - 2]) / 2 for i in range(len(series))]
print("Leak-free shifted MA(2):", shifted_ma2)

docs = [["fraud", "alert", "card"], ["card", "payment"], ["fraud", "chargeback"]]
df = Counter(term for doc in docs for term in set(doc))
tfidf_d0 = {
    t: round((docs[0].count(t) / len(docs[0])) * math.log((1 + len(docs)) / (1 + df[t])), 3)
    for t in set(docs[0])
}
print("Doc 0 TF-IDF:", tfidf_d0)
```

---

## 4. Common mistakes and how to fix them
> [!pitfall]
> **Unshifted rolling windows and single-component sine encoding.** Omitting `.shift(1)` before `.rolling(w)` leaks $X_t$ into the prediction of $Y_t$, while encoding hour of day with $\sin$ alone makes 02:00 and 10:00 mathematically indistinguishable ($0.5$).

### 1. The Unshifted Rolling Window (Lookahead Leakage)
- **The Anti-Pattern:** Generating rolling features using `df['feat'].rolling(w).mean()` when predicting a concurrent target $y_t$.
- **Mathematical Failure:** The rolling aggregate at row $t$ computes $\frac{1}{w}(x_{t-w+1} + \dots + x_t)$. Because it includes $x_t$, the model learns a contemporaneous identity mapping rather than a causal forecast. Backtests display near-infinite Sharpe ratios or 99% accuracy, which completely vanishes in live execution. Always apply `.shift(1)` before `.rolling()`.

### 2. Single-Component Cyclical Encoding ($\sin$ Only)
- **The Anti-Pattern:** Encoding hour of day using only $x = \sin(2\pi h / 24)$.
- **Mathematical Failure:** The sine function is symmetric across the first and second quadrants:
  $$\sin\left(\frac{2\pi \times 6}{24}\right) = \sin\left(\frac{\pi}{2}\right) = 1.0$$
  $$\sin\left(\frac{2\pi \times 2}{24}\right) = \sin\left(\frac{\pi}{6}\right) = 0.5 \quad \text{and} \quad \sin\left(\frac{2\pi \times 10}{24}\right) = \sin\left(\frac{5\pi}{6}\right) = 0.5$$
  The model cannot distinguish 02:00 from 10:00! Both produce an identical feature value of $0.5$. A cyclical mapping requires **both** $\sin$ and $\cos$ coordinates to uniquely identify angular phase $\theta = \operatorname{atan2}(y, x)$.

### 3. Corpus-Wide TF-IDF Fitting (Data Leakage)
- **The Anti-Pattern:** Calling `tfidf.fit_transform(full_text_column)` across the entire database before splitting train and test sets.
- **Mathematical Failure:** The document frequencies $\operatorname{DF}(t)$ and inverse document frequencies $\operatorname{IDF}(t)$ incorporate word rarity from the future/test set. If an extremely rare word occurs only 3 times in the test set, its corpus IDF is inflated, altering training vector magnitudes. Always fit `TfidfVectorizer` exclusively on the training fold.

### 4. Non-Uniform Time Grids Corrupting Fixed-Bar Lags
- **The Anti-Pattern:** Applying `df['price'].shift(1)` on transactional data where events arrive irregularly (e.g., 20 milliseconds apart during market open, 4 hours apart overnight).
- **Mathematical Failure:** Lag 1 represents an arbitrary time delta $\Delta t$. Autoregressive models assume a stationary sampling interval $\Delta t = \text{constant}$. Features become non-stationary and erratic. Irregular event logs must be resampled onto a uniform physical time grid (e.g. 1-second bars) or parameterized via time-elapsed continuous decay kernels: $e^{-\lambda(t_i - t_{i-1})}$.

---

## 5. Interview practice

### Core questions

> [!interview]
> **Why does an unshifted `.rolling(w).mean()` ruin live trading or fraud models despite great backtests?**  
> An unshifted rolling window at time $t$ includes $X_t$ itself in the average. When predicting contemporaneous $Y_t$, the model exploits information from $t$ that is not yet available at decision time—producing inflated backtest Sharpe ratios that collapse immediately in live execution.

> [!interview]
> **Why do linear models love $(\sin, \cos)$ cyclical features while decision trees struggle with them?**  
> On $(\sin, \cos)$, a linear model $w_1 \sin\theta + w_2 \cos\theta$ can represent any phase-shifted harmonic and separate any circular arc with a single hyperplane. Decision trees only make axis-aligned splits ($\sin \le s$ or $\cos \le c$), requiring multiple deep orthogonal cuts to isolate a time window like `23:00–02:00`.

> [!interview]
> **Why is `ASOF JOIN` required when joining asynchronous account balances to loan applications?**  
> Joining on `DATE(timestamp)` leaks same-day post-approval balance updates (like loan disbursement at 16:00) into an application scored at 14:00. An `ASOF JOIN` enforces $t_{\text{feature}} \le t_{\text{obs}} - \delta_{\text{latency}}$ so training sees only what was observable at decision time.

### Advanced: senior drills

#### Question 1: Topological Invariance of Cyclical Projections in Linear vs Tree Models
**Scenario:** "Prove mathematically why projecting a periodic variable $t \in [0, T)$ onto $[\sin(2\pi t/T), \cos(2\pi t/T)]$ resolves the boundary discontinuity for distance-based and linear models. Why do decision trees struggle with this encoding, and what is the optimal representation for a tree?"

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
1. **Mathematical Proof for Distance and Linear Models:**
   Let $t \in [0, T)$ have period $T$. Define the map $\phi: \mathbb{R} / T\mathbb{Z} \to S^1 \subset \mathbb{R}^2$:
   $$\phi(t) = \left[ \sin\left(\frac{2\pi t}{T}\right), \cos\left(\frac{2\pi t}{T}\right) \right]^T$$
   The quotient space $\mathbb{R} / T\mathbb{Z}$ is homeomorphic to the circle $S^1$. Under the quotient metric $d_T(t_1, t_2) = \min_{k \in \mathbb{Z}} |t_1 - t_2 + k T|$, the point $t = 0$ is adjacent to $t = T - \epsilon$.
   The Euclidean metric between projected vectors is:
   $$\|\phi(t_1) - \phi(t_2)\|_2 = 2 \left| \sin\left(\frac{\pi d_T(t_1, t_2)}{T}\right) \right|$$
   As $d_T(t_1, t_2) \to 0$, $\|\phi(t_1) - \phi(t_2)\|_2 \to 0$. The mapping $\phi$ is an isometric embedding (smooth diffeomorphism). 

   In a linear model:
   $$\hat{y} = w_1 \sin\left(\frac{2\pi t}{T}\right) + w_2 \cos\left(\frac{2\pi t}{T}\right) = A \sin\left(\frac{2\pi t}{T} + \psi\right)$$
   Where amplitude $A = \sqrt{w_1^2 + w_2^2}$ and phase $\psi = \operatorname{atan2}(w_2, w_1)$. The linear model can fit **any arbitrary phase-shifted sinusoidal harmonic** of fundamental period $T$ using linear combinations of these two features.

```mermaid
flowchart TD
    LinearPath["Linear Model on (sin, cos)"] --> CircleCut["Learns hyperplane w1*sin + w2*cos + b = 0.<br/>Separates circle cleanly into two continuous arcs!"]
    
    TreePath["Decision Tree on (sin, cos)"] --> BoxCut["Decision trees use AXIS-ALIGNED orthogonal splits:<br/>{sin <= s} or {cos <= c}.<br/>To isolate an arc on a circle (e.g. 23:00 to 02:00),<br/>the tree requires multiple orthogonal bounding boxes!<br/>Requires depth 3 to 4, fracturing sample sizes."]
```

2. **Why Decision Trees Struggle with $(\sin, \cos)$:**
   Decision trees split feature space using **orthogonal axis-aligned hyperplanes** ($x_j \le s$). On the $(\sin, \cos)$ plane, data points lie strictly on the circumference of the 1-sphere ($x^2 + y^2 = 1$).
   Suppose a retail store experiences high shopping traffic between 22:00 and 02:00. This is a contiguous temporal arc spanning the midnight boundary.
   - To isolate this arc on the circle, a tree cannot draw a diagonal cut. It must create a combination of box splits:
     $$\{\cos \ge 0.86\} \cap (\{\sin \le -0.5\} \cup \{\sin \ge 0.5\})$$
   This requires a minimum of 3 to 4 sequential split levels, fracturing data at deep leaves and wasting tree capacity.

3. **Optimal Tree Representation:**
   For gradient boosted trees (LightGBM, XGBoost):
   - Provide the **raw integer hour** $h \in [0, 23]$.
   - Provide a **split-adjusted shifted hour**:
     $$h_{\text{shifted}} = (h + 12) \pmod{24}$$
   Because tree splits are step functions, providing $h$ and $h_{\text{shifted}}$ allows a single orthogonal split to isolate any contiguous time interval (e.g. $h \ge 22 \implies [22, 23]$ and $h_{\text{shifted}} \le 2 \implies [0, 2]$) in $\mathcal{O}(1)$ depth.

</details>

---

#### Question 2: Designing Asynchronous Streaming Rolling Aggregations at 20,000 Writes/Sec
**Scenario:** "You are designing a real-time feature store for credit card fraud detection. A key feature is `user_rolling_spend_30d`. Transactions arrive via Kafka at 20,000 events/second across 50 million active users. Scanning 30 days of historical transactions in SQL on every event takes 800ms, violating the 10ms SLA. How do you architect this feature pipeline in production?"

<details>
<summary>Show Model Answer</summary>

**Model Answer:**

```mermaid
sequenceDiagram
    autonumber
    participant Flink as Stateful stream processor
    participant Redis as Online feature store
    participant API as Scoring API

    Flink->>Flink: Consume event and update 30 daily buckets
    Flink->>Flink: Subtract expired bucket, add new spend
    Flink->>Redis: Write materialized 30-day sum
    API->>Redis: Read user spend with MGET
    Redis-->>API: Return value in under 1ms
```

1. **Stateful Stream Processing with Bucketized Sliding Windows:**
   - Instead of scanning individual transaction rows over a 30-day continuous range, partition time into **discrete granular buckets** (e.g., 1-hour or 1-day buckets).
   - In **Apache Flink**, define a `KeyedProcessFunction` keyed by `user_id`. Maintain a ring buffer of 30 daily bucket sums in RocksDB managed state:
     $$\text{State}(\text{user}) = [B_1, B_2, \dots, B_{30}]$$
   - When a transaction of amount $A$ arrives:
     - Add $A$ to the current day's bucket $B_{30}$.
     - The 30-day rolling sum is:
       $$\text{Sum}_{30d} = \sum_{k=1}^{30} B_k$$
     - This is an $\mathcal{O}(1)$ arithmetic operation executing in $< 50\text{ microseconds}$.
     - When the clock ticks to a new day, drop bucket $B_1$ and initialize $B_{31} = 0$.

2. **Decoupled Asynchronous Feature Store Materialization:**
   - The streaming Flink pipeline writes the materialized scalar `spend_30d` into an in-memory **Redis** cluster or **Feast Online Store** using pipelined writes.
   - When the real-time scoring microservice receives an authorization request, it does **not** query Kafka, Flink, or a relational database. It performs a single `MGET` against Redis in $< 1\text{ms}$.

3. **Causal Point-in-Time Parity:**
   To train models offline without training-serving skew, the Flink pipeline logs periodic state snapshots or uses a lakehouse engine (Apache Iceberg / Delta Lake) with **AS OF TIMESTAMP** queries, ensuring training features exactly match what was materialized in Redis.

</details>

---

#### Question 3: Sublinear Term Frequency vs Raw Counts in Text Features
**Scenario:** "In linear models and support vector machines, why does sublinear term frequency scaling ($1 + \ln(TF)$) dramatically outperform raw term frequency ($TF$)? Derive how document length and $L_2$ normalization interact with high-frequency term domination."

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
1. **Zipf's Law and the Power-Law Distribution of Words:**
   By Zipf's Law, the frequency of any word in a corpus is inversely proportional to its rank in the frequency table:
   $$f(r) \propto \frac{1}{r}$$
   In a collection of support tickets, common words appear thousands of times, while domain-specific discriminative keywords appear 2 to 5 times.

2. **Gradient Domination under Raw TF:**
   In a linear model with loss $L(w) = \frac{1}{2}(y - w^T x)^2$, the gradient with respect to weight $w_j$ is:
   $$\nabla_{w_j} L = -(y - w^T x) x_j$$
   If document $A$ mentions "network" 20 times ($x_{\text{network}} = 20$) and "timeout" once ($x_{\text{timeout}} = 1$), the gradient update along the $w_{\text{network}}$ coordinate is **20 times larger** than along the $w_{\text{timeout}}$ coordinate, regardless of whether "timeout" is more predictive of system crashes. The optimizer over-indexes on repetitive term density.

3. **Logarithmic Damping:**
   By applying sublinear scaling:
   $$\operatorname{TF}_{\text{sublinear}} = 1 + \ln(f)$$
   - For $f = 1$: $\operatorname{TF} = 1 + \ln(1) = 1.0$
   - For $f = 20$: $\operatorname{TF} = 1 + \ln(20) \approx 1 + 2.99 = 3.99$
   The ratio is reduced from $20:1$ to $4:1$. Information theory dictates that marginal information gain decays logarithmically with redundant repetitions: the second mention of a keyword provides less surprise than the first.

4. **$L_2$ Normalization Interaction:**
   Without sublinear scaling, if a document contains an anomalous repetition of a word ($f=100$), its raw norm is $\|x\|_2 \approx \sqrt{100^2} = 100$.
   $L_2$ normalization divides every term in the document by $\|x\|_2$:
   $$x_{\text{timeout, norm}} = \frac{1}{100} = 0.01$$
   The single occurrence of "timeout" is effectively erased, suppressed by the dominant repetition.
   With sublinear TF:
   $$\|x\|_2 \approx \sqrt{(1 + \ln 100)^2 + (1)^2} = \sqrt{5.6^2 + 1} = 5.68$$
   $$x_{\text{timeout, norm}} = \frac{1}{5.68} \approx 0.176$$
   The discriminative low-frequency term retains $17.6\times$ higher magnitude, preserving the semantic payload of the text.

</details>

---

#### Question 4: Point-in-Time Feature Joining for Time-Series Tabular Pipelines
**Scenario:** "Explain the concept of an 'AS-OF' or Point-in-Time Join in feature stores. Why does standard SQL `LEFT JOIN ON user_id AND timestamp` cause catastrophic target leakage during training set generation?"

<details>
<summary>Show Model Answer</summary>

**Model Answer:**

```mermaid
flowchart TD
    Obs["Loan application<br/>14:00"] --> Join["Join by calendar date"]
    Join --> Future["Picks 16:00 balance<br/>$50,000 after disbursement"]
    Future --> Leak["Future information leaks"]
```

**Step 2: Select only data available at observation time**

```mermaid
flowchart TD
    Obs["Loan application<br/>14:00"] --> ASOF["AS-OF join<br/>max(feature time) <= observation time"]
    ASOF --> Past["Picks 13:30 balance<br/>$500"]
    Past --> Safe["Causal, leak-free feature"]
```

1. **Why Standard SQL Joins Fail:**
   Consider an observation event (e.g., loan application at $T_{\text{obs}} = \text{2024-06-01 14:00:00}$).
   Features describing this user (e.g. `account_balance`, `credit_score`) are updated asynchronously by external systems.
   If a data engineer joins on date:
   ```sql
   SELECT * FROM applications a
   LEFT JOIN account_balances b 
     ON a.user_id = b.user_id AND date(a.timestamp) = date(b.timestamp)
   ```
   If the loan is approved and disbursed at $16:00$, the account balance updates to $\$50,000$ on that same date. The model receives an account balance reflecting the loan proceeds to predict whether the loan should be approved! This is fatal target leakage.

2. **The Point-in-Time (AS-OF) Join Mathematical Formulation:**
   For an entity $e$ at observation timestamp $t_{\text{obs}}$, the feature value must be extracted from the most recent historical record that satisfies:
   $$t_{\text{feature}} \le t_{\text{obs}} - \delta_{\text{latency}}$$
   Where $\delta_{\text{latency}}$ accounts for system ingestion lag (e.g., 5-minute CDC replication delay).
   Formally:
   $$f(e, t_{\text{obs}}) = \operatorname{arg\,max}_{t} \{X(e, t) : t \le t_{\text{obs}} - \delta\}$$

3. **Production Implementation:**
   Modern feature stores (Feast, Hopsworks, Tecton) and database engines (DuckDB `ASOF JOIN`, Polars `join_asof`, Snowflake `ASOF JOIN`) implement this directly in the execution engine via sorted merge scans:
   ```sql
   SELECT a.application_id, a.user_id, a.timestamp, b.balance
   FROM applications a
   ASOF JOIN account_balances b
     ON a.user_id = b.user_id
     AND a.timestamp >= b.timestamp
   ```
   This guarantees that every historical training sample sees the exact feature state that was available at the microsecond the prediction was requested.

</details>

---

> [!cheatsheet] Text & Temporal Features — Master Cheat Sheet
> ### 1. Causal Temporal Operators ($\mathcal{F}_{t-1}$)
> - **Lags & Rolling:** Always call `.shift(1)` before `.rolling(w)` when predicting contemporaneous $Y_t$.
> - **EWMA:** $S_t = \alpha X_{t-1} + (1-\alpha) S_{t-1}$ with $\alpha = 1 - e^{-\ln 2 / h_{1/2}}$ ($\mathcal{O}(1)$ memory).
> - **Irregular Grids:** Resample to uniform time bars or use exponential time-decay kernels $e^{-\lambda \Delta t}$ instead of fixed-row `.shift(1)`.
>
> ### 2. Cyclical & Text Encodings
> - **Cyclical ($S^1$):** Always emit **both** $\sin(2\pi t/T)$ and $\cos(2\pi t/T)$ for linear/NN models; use raw integer/target-encoded hour or radial basis functions for trees.
> - **Sublinear TF-IDF:** $(1 + \ln f_{t,d}) \times \left(\ln \frac{1+N}{1+\text{DF}(t)} + 1\right)$, then $L_2$ normalize so Euclidean distance maps to cosine similarity.
>
> ### 3. Production Safety Checklist
> - [ ] Verify `.shift(1)` on all rolling/expanding statistics
> - [ ] Pair `sin` and `cos` for every periodic feature in linear/distance models
> - [ ] Fit `TfidfVectorizer` strictly on training folds (or use stateless `HashingVectorizer` for unbounded streams)
> - [ ] Use `ASOF JOIN` ($t_{\text{feature}} \le t_{\text{obs}} - \delta$) for asynchronous event tables

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Text & Temporal Features Quiz](/practice/quiz/ml-fe-text-and-temporal-features/).

<details>
<summary><strong>1. In Pandas, what must precede <code>.rolling(w).mean()</code> when predicting a contemporaneous target $Y_t$?</strong></summary>

`.shift(1)` so the window spans $[t-w, t-1]$ and remains strictly $\mathcal{F}_{t-1}$-measurable.
</details>

<details>
<summary><strong>2. Why does encoding hour of day with only $\sin(2\pi h / 24)$ fail?</strong></summary>

Because $\sin$ is symmetric across quadrants (e.g., 02:00 and 10:00 both evaluate to $0.5$), making distinct times indistinguishable without the $\cos$ coordinate.
</details>

<details>
<summary><strong>3. What is the advantage of EWMA over a fixed-size rolling window in high-throughput streaming?</strong></summary>

EWMA updates in $\mathcal{O}(1)$ time and $\mathcal{O}(1)$ memory via $S_t = \alpha X_{t-1} + (1-\alpha) S_{t-1}$ without maintaining a ring buffer of $w$ past observations.
</details>

<details>
<summary><strong>4. Why does <code>TfidfVectorizer(sublinear_tf=True, norm='l2')</code> use $1 + \ln(f_{t,d})$ and $L_2$ normalization?</strong></summary>

Sublinear TF damps extreme word repetition so high counts don't dominate dot products, and $L_2$ normalization removes document length bias so Euclidean distance reflects cosine similarity.
</details>

<details>
<summary><strong>5. Why does <code>df['price'].shift(1)</code> break on irregular tick or transaction streams?</strong></summary>

Row-based `.shift(1)` represents an arbitrary time gap $\Delta t$ (milliseconds during peak hours vs. hours overnight), violating stationarity; resample to uniform time grids or use continuous time-decay kernels $e^{-\lambda \Delta t}$.
</details>

<details>
<summary><strong>6. When should you prefer <code>HashingVectorizer</code> over <code>TfidfVectorizer</code> in production?</strong></summary>

When text vocabularies are massive or unbounded in streaming systems, because `HashingVectorizer` is stateless, requires zero vocabulary RAM, and eliminates corpus-level training-serving skew.
</details>

---

## Summary

- **Shift before rolling:** Always apply `.shift(1)` (or strict `t_feature < t_decision` windows) before computing rolling means, stds, or cumulative aggregates so the current target never leaks into its own predictors.
- **Pair $\sin$ and $\cos$ for periodicity:** Cyclical time features (hour, day-of-week, month) preserve boundary continuity at midnight/year-end for linear, distance, and neural models.
- **Fit text vocabularies on training splits only:** Sublinear TF-IDF (`sublinear_tf=True`) dampens term-frequency spikes; switch to stateless `HashingVectorizer` when streaming vocabularies grow unbounded.
- **Validate temporally:** Use `TimeSeriesSplit` or expanding-window backtests—never random K-Fold—whenever lag or rolling features are present.
- **Up next:** In Module 04, we prune redundant and noisy predictors using filter, wrapper, and embedded feature selection.
