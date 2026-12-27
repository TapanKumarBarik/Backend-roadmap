# Estimating Effects from Observational Data

<!-- hero: hld -->
**Track 14: Privacy & Causal Inference · Lesson 7 of 8** · Prerequisites: [Causal Graphs and Adjustment](../05-causal-graphs-and-adjustment/README.md), [Track 03: Linear Models and SVM](../../03-linear-models-and-svm/README.md)

> [!sixty]
> 1. **Observational identification rests on three pillars:** **Consistency** ($Y = Y(T)$), **Unconfoundedness / Ignorability** ($(Y(1), Y(0)) \perp T \mid X$), and **Positivity / Overlap** ($0 < P(T=1 \mid X=x) < 1$ for all $x$).
> 2. **The Propensity Score $e(x) = P(T=1 \mid X=x)$ compresses high-dimensional confounding to a scalar.** By the Rosenbaum–Rubin theorem, conditioning on $e(X)$ balances the entire covariate vector $X$ between treated and control groups.
> 3. **IPTW reweights the population—but extreme propensities explode variance.** Inverse Probability of Treatment Weighting ($w_i = 1/\hat{e}(x_i)$ for treated, $1/(1-\hat{e}(x_i))$ for control) creates a pseudo-RCT, unless $\hat{e}(x) \approx 0$ or $1$ (**positivity violation**).
> 4. **Doubly Robust (AIPW) combines propensity weighting with outcome regression.** AIPW is consistent if **either** the propensity model $\hat{e}(x)$ **or** the outcome model $\hat{\mu}_t(x)$ is correctly specified—giving two chances to get it right.
> 5. **When unmeasured confounders remain, use quasi-experiments.** **Difference-in-Differences (DiD)** cancels time-invariant unobserved confounding under **parallel trends**, while **Instrumental Variables (IV / 2SLS)** isolate exogenous variation under **relevance** and **exclusion**.

## Roadmap

Knowing *which* variables $Z$ to adjust for (via a Causal DAG) is only half the battle. In high-dimensional production logs, exact stratification over $Z$ fails because every cell is empty (**curse of dimensionality**). Meanwhile, unmeasured confounders sometimes rule out backdoor adjustment altogether.

After this lecture you will be able to:
- Verify the **Ignorability**, **Positivity (Overlap)**, and **SUTVA** assumptions on real observational datasets.
- Estimate ATE using **Propensity Score Matching (PSM)**, **Inverse Probability of Treatment Weighting (IPTW)**, and **Doubly Robust Augmented IPTW (AIPW)**.
- Diagnose **positivity violations** and stabilize extreme propensity weights.
- Apply **Difference-in-Differences (DiD)** and **Instrumental Variables (IV / 2SLS)** when unmeasured confounders exist.

> [!key]
> **Doubly Robust (AIPW)** is the workhorse estimator of modern observational causal inference: it pairs an outcome regression $\hat{\mu}_t(x)$ with propensity-weighted residuals, remaining unbiased as long as *at least one* of the two models is correctly specified.

<!-- play: ml-causal-confounder-lab -->

---

## Why This Matters

In 2022, a B2B SaaS platform wanted to measure whether assigning a dedicated Customer Success Manager (CSM, $T=1$) reduced annual enterprise churn ($Y$). An A/B test was politically blocked because enterprise contracts promised white-glove onboarding to high-ARR accounts.

The analytics team ran naive **Inverse Probability of Treatment Weighting (IPTW)** across 120 account features. Two issues blew up the estimate:
1. **Positivity Violation:** Every account with $\text{ARR} > \$500\text{k}$ received a CSM ($e(x) \approx 0.998$), while accounts under $\$10\text{k}$ almost never did ($e(x) \approx 0.002$). One $\$9\text{k}$ account that happened to receive a CSM got weight $1 / 0.002 = 500$, dominating the entire ATE estimate!
2. **Model Misspecification:** Their linear outcome model missed a strong non-linear interaction between usage drop and contract length.

By restricting analysis to the **common support region** ($e(x) \in [0.05, 0.95]$), switching to **Doubly Robust (AIPW)** with non-linear outcome models, and cross-checking against a **Difference-in-Differences** rollout across regions, they recovered a stable, credible $-4.2\%$ churn reduction.

---

## 1. Architectural & Mathematical Foundations

### Identifiability Assumptions (Potential Outcomes)

To estimate $\tau = \mathbb{E}[Y(1) - Y(0)]$ from observational data $(X_i, T_i, Y_i)$, we require:
1. **SUTVA (Stable Unit Treatment Value Assumption):** No interference between units ($Y_i$ depends only on $T_i$, not $T_j$) and no hidden versions of treatment.
2. **Unconfoundedness (Conditional Ignorability):** $(Y(1), Y(0)) \perp T \mid X$ (no unmeasured confounders).
3. **Positivity (Overlap):** $0 < P(T=1 \mid X=x) < 1$ for every $x$ with $P(X=x) > 0$.

```mermaid
flowchart TD
    Q["Need Causal Effect from Observational Data?"] --> U{"Unmeasured Confounders?"}
    U -->|"No (Ignorability holds)"| P{"Overlap 0 < e(x) < 1?"}
    P -->|"Yes"| DR["AIPW (Doubly Robust) / IPTW / Matching"]
    P -->|"No (Deterministic regions)"| CS["Trim to Common Support / Overlap Weights"]
    U -->|"Yes"| QE{"What structure is available?"}
    QE -->|"Panel data + Parallel Trends"| DID["Difference-in-Differences (DiD)"]
    QE -->|"Exogenous Instrument Z"| IV["Instrumental Variables (2SLS)"]
```

> [!model]
> Think of **Doubly Robust (AIPW)** like **an airplane with two independent altimeters** (an outcome model $\hat{\mu}_t(x)$ and a propensity model $\hat{e}(x)$). Even if one instrument is miscalibrated, the other corrects the error—so you only crash if *both* models are simultaneously wrong.

### Propensity Score, IPTW, and AIPW

**Rosenbaum & Rubin (1983)** proved that if $(Y(1), Y(0)) \perp T \mid X$, then conditioning on the scalar **propensity score** $e(x) = P(T=1 \mid X=x)$ is sufficient:

$$(Y(1), Y(0)) \perp T \mid e(X)$$

1. **Propensity Score Matching (PSM):** Pair each treated unit $i$ with control unit(s) $j$ having $|\hat{e}(x_i) - \hat{e}(x_j)| < \text{caliper}$. Simple and interpretable, but discards unmatched units and can be sensitive to caliper width.
2. **IPTW (Horvitz–Thompson / Hájek):** Reweight each unit by the inverse probability of receiving its observed treatment:
   $$\hat{\tau}_{\text{IPTW}} = \frac{1}{N} \sum_{i=1}^N \left( \frac{T_i Y_i}{\hat{e}(X_i)} - \frac{(1 - T_i) Y_i}{1 - \hat{e}(X_i)} \right)$$
   (In practice, use **Hájek normalized weights** dividing by $\sum \frac{T_i}{\hat{e}(X_i)}$ and $\sum \frac{1-T_i}{1-\hat{e}(X_i)}$ to reduce variance.)
3. **Doubly Robust / Augmented IPTW (AIPW):** Let $\hat{\mu}_1(x) \approx \mathbb{E}[Y \mid T=1, X=x]$ and $\hat{\mu}_0(x) \approx \mathbb{E}[Y \mid T=0, X=x]$:
   $$\hat{\tau}_{\text{AIPW}} = \frac{1}{N} \sum_{i=1}^N \left[ \big(\hat{\mu}_1(X_i) - \hat{\mu}_0(X_i)\big) + \frac{T_i\big(Y_i - \hat{\mu}_1(X_i)\big)}{\hat{e}(X_i)} - \frac{(1 - T_i)\big(Y_i - \hat{\mu}_0(X_i)\big)}{1 - \hat{e}(X_i)} \right]$$

#### Hand-Worked Numeric Example: IPTW vs. AIPW on 2 Strata

Suppose $N = 100$ users are split evenly between **Young** ($50$ users) and **Senior** ($50$ users):
- **Young ($x=0$):** $e(0) = 0.8$ ($40$ treated with mean $Y=10$; $10$ control with mean $Y=6$). True stratum effect $= 10 - 6 = 4$.
- **Senior ($x=1$):** $e(1) = 0.2$ ($10$ treated with mean $Y=14$; $40$ control with mean $Y=10$). True stratum effect $= 14 - 10 = 4$.
- **Naive Diff:** Treated mean $= \frac{40(10)+10(14)}{50} = 10.8$; Control mean $= \frac{10(6)+40(10)}{50} = 9.2$. Naive $= 10.8 - 9.2 = \mathbf{1.6}$ (severely biased!).
- **IPTW:**
  - Treated weighted sum: $40 \cdot \frac{10}{0.8} + 10 \cdot \frac{14}{0.2} = 500 + 700 = 1200 \implies / 100 = 12.0$.
  - Control weighted sum: $10 \cdot \frac{6}{0.2} + 40 \cdot \frac{10}{0.8} = 300 + 500 = 800 \implies / 100 = 8.0$.
  - $\hat{\tau}_{\text{IPTW}} = 12.0 - 8.0 = \mathbf{4.0}$ (exact recovery!).

### Quasi-Experimental Methods (When Unmeasured Confounders Exist)

| Method | Key Identifying Assumption | Formula / Estimator | Failure Mode |
| :--- | :--- | :--- | :--- |
| **Difference-in-Differences (DiD)** | **Parallel Trends:** Without treatment, treated & control would follow parallel trajectories | $\hat{\tau}_{\text{DiD}} = (\bar{Y}_{\text{T,post}} - \bar{Y}_{\text{T,pre}}) - (\bar{Y}_{\text{C,post}} - \bar{Y}_{\text{C,pre}})$ | Differential pre-trends, anticipation effects, staggered TWFE bias |
| **Instrumental Variables (IV / 2SLS)** | **Relevance** ($\text{Cov}(Z, T) \neq 0$), **Exclusion** ($Z \to T \to Y$ only), **Monotonicity** | $\hat{\tau}_{\text{Wald}} = \frac{\mathbb{E}[Y \mid Z=1] - \mathbb{E}[Y \mid Z=0]}{\mathbb{E}[T \mid Z=1] - \mathbb{E}[T \mid Z=0]}$ | **Weak instruments** ($F < 10$) explode bias; estimates **LATE** (compliers only) |

> [!pitfall]
> **Weak Instrument Bias:** If an instrument $Z$ only weakly predicts treatment $T$ (first-stage $F$-statistic $< 10$), dividing by $\hat{\mathbb{E}}[T \mid Z=1] - \hat{\mathbb{E}}[T \mid Z=0] \approx 0$ blows up variance and biases 2SLS toward the confounded OLS estimate. Always check first-stage strength!

---

## 2. Production Implementation & Try It Live

### Try It Live (Browser Python)

This pure-Python script simulates a non-linear confounded observational dataset (true $\text{ATE} = +2.5$), fits a logistic **propensity score model** $\hat{e}(x)$ and linear **outcome models** $\hat{\mu}_0(x), \hat{\mu}_1(x)$, and compares **Naive**, **Outcome Regression (misspecified)**, **IPTW (Hájek)**, and **Doubly Robust (AIPW)**—showing that AIPW stays accurate even when the outcome model is linear on non-linear data:

```python
import math
import random

def sigmoid(z):
    return 1.0 / (1.0 + math.exp(-max(-30.0, min(30.0, z))))

def fit_logistic(X, y, lr=0.2, steps=400):
    d = len(X[0])
    w = [0.0] * d
    n = len(X)
    for _ in range(steps):
        grad = [0.0] * d
        for xi, yi in zip(X, y):
            p = sigmoid(sum(wj * xij for wj, xij in zip(w, xi)))
            err = p - yi
            for j in range(d):
                grad[j] += err * xi[j]
        for j in range(d):
            w[j] -= lr * grad[j] / n
    return w

def fit_ols(X, y):
    k = len(X[0])
    xtx = [[0.0] * k for _ in range(k)]
    xty = [0.0] * k
    for xi, yi in zip(X, y):
        for i in range(k):
            xty[i] += xi[i] * yi
            for j in range(k):
                xtx[i][j] += xi[i] * xi[j]
    aug = [xtx[i][:] + [xty[i]] for i in range(k)]
    for col in range(k):
        piv = max(range(col, k), key=lambda r: abs(aug[r][col]))
        aug[col], aug[piv] = aug[piv], aug[col]
        div = aug[col][col]
        for j in range(col, k + 1):
            aug[col][j] /= div
        for r in range(k):
            if r != col:
                fac = aug[r][col]
                for j in range(col, k + 1):
                    aug[r][j] -= fac * aug[col][j]
    return [aug[i][k] for i in range(k)]

def dot(w, x):
    return sum(wi * xi for wi, xi in zip(w, x))

# Generate observational data with true ATE = +2.5
rng = random.Random(42)
N = 2000
X, T, Y = [], [], []
for _ in range(N):
    x1 = rng.gauss(0, 1)
    # Propensity depends linearly on x1 (true logistic model)
    p_t = sigmoid(1.1 * x1 - 0.2)
    t = 1 if rng.random() < p_t else 0
    # Non-linear baseline outcome (so linear outcome model is misspecified!)
    mu0 = 2.0 * x1 + 1.5 * (x1 ** 2)
    y = mu0 + 2.5 * t + rng.gauss(0, 0.8)
    X.append([1.0, x1])
    T.append(t)
    Y.append(y)

naive = (sum(y for t, y in zip(T, Y) if t == 1) / sum(T)) - (sum(y for t, y in zip(T, Y) if t == 0) / (N - sum(T)))

# Fit propensity score e_hat(x) and misspecified linear outcome models mu0_hat, mu1_hat
w_prop = fit_logistic(X, T)
e_hat = [min(0.98, max(0.02, sigmoid(dot(w_prop, xi)))) for xi in X]

X1 = [xi for xi, t in zip(X, T) if t == 1]
Y1 = [yi for yi, t in zip(Y, T) if t == 1]
X0 = [xi for xi, t in zip(X, T) if t == 0]
Y0 = [yi for yi, t in zip(Y, T) if t == 0]
w_mu1 = fit_ols(X1, Y1)
w_mu0 = fit_ols(X0, Y0)

mu1_hat = [dot(w_mu1, xi) for xi in X]
mu0_hat = [dot(w_mu0, xi) for xi in X]

# Outcome regression (misspecified)
reg_ate = sum(m1 - m0 for m1, m0 in zip(mu1_hat, mu0_hat)) / N

# Hajek IPTW
w1_sum = sum(t / e for t, e in zip(T, e_hat))
w0_sum = sum((1 - t) / (1 - e) for t, e in zip(T, e_hat))
iptw_ate = sum((t * y) / e for t, y, e in zip(T, Y, e_hat)) / w1_sum - sum(((1 - t) * y) / (1 - e) for t, y, e in zip(T, Y, e_hat)) / w0_sum

# Doubly Robust (AIPW)
aipw_vals = [
    (m1 - m0) + (t * (y - m1) / e) - ((1 - t) * (y - m0) / (1 - e))
    for t, y, e, m1, m0 in zip(T, Y, e_hat, mu1_hat, mu0_hat)
]
aipw_ate = sum(aipw_vals) / N

print("True Causal ATE:               +2.5000")
print(f"Naive Difference:              {naive:+.4f}")
print(f"Linear Outcome Reg (misspec):  {reg_ate:+.4f}")
print(f"Hajek IPTW:                    {iptw_ate:+.4f}")
print(f"Doubly Robust (AIPW):          {aipw_ate:+.4f}")
```

---

## 3. Common Pitfalls & Case Study

### Common Pitfalls

1. **Positivity Violations & Extreme Weights:** When $\hat{e}(x) = 0.001$, a single control/treated observation gets weight $1000$. Always plot propensity score distributions for $T=1$ vs. $T=0$; trim to common support ($e(x) \in [0.05, 0.95]$) or use **overlap weights** ($w_1 = 1 - e(x), w_0 = e(x)$).
2. **Staggered Difference-in-Differences (TWFE Bias):** Classic Two-Way Fixed Effects regressions break when different regions adopt a feature at *different times* and treatment effects evolve over time (Callaway & Sant'Anna, 2021). Use cohort-specific event-study estimators instead.
3. **Confusing LATE with ATE in Instrumental Variables:** An instrument $Z$ (e.g., an encouragement email) only estimates the **Local Average Treatment Effect (LATE)** on **compliers**—users whose treatment changes because of $Z$—not the entire population.

### Case Study: Evaluating a Free-Shipping Threshold Change via DiD

A retail platform lowered its free-shipping threshold from $\$50$ to $\$35$ in Canada (treated) while keeping the U.S. at $\$50$ (control).
- **Pre-period (4 weeks prior):** Canada avg weekly spend $=\$110$, U.S. $=\$125$ (difference $= -\$15$).
- **Parallel Trends Check:** Weekly spend curves in both countries moved in lockstep over the 8 weeks prior to launch.
- **Post-period (4 weeks after):** Canada $=\$124$, U.S. $=\$131$ (difference $= -\$7$).
- **DiD Estimate:** $(-7) - (-15) = +\$8$ per user per week, cancelling out seasonal macro trends and baseline country differences.

---

> [!cheatsheet] Observational Effect Estimation — Master Cheat Sheet
> ### 1. Core Estimators
> - **Propensity Score:** $e(x) = P(T=1 \mid X=x)$.
> - **IPTW:** $\frac{1}{N}\sum \big(\frac{T_i Y_i}{e(X_i)} - \frac{(1-T_i)Y_i}{1-e(X_i)}\big)$ (prefer Hájek normalized weights).
> - **AIPW (Doubly Robust):** $\frac{1}{N}\sum \big[(\hat{\mu}_1 - \hat{\mu}_0) + \frac{T_i(Y_i - \hat{\mu}_1)}{\hat{e}} - \frac{(1-T_i)(Y_i - \hat{\mu}_0)}{1-\hat{e}}\big]$.
> - **DiD:** $(\bar{Y}_{\text{T,post}} - \bar{Y}_{\text{T,pre}}) - (\bar{Y}_{\text{C,post}} - \bar{Y}_{\text{C,pre}})$.
> - **IV (Wald):** $\frac{\mathbb{E}[Y \mid Z=1] - \mathbb{E}[Y \mid Z=0]}{\mathbb{E}[T \mid Z=1] - \mathbb{E}[T \mid Z=0]}$.
>
> ### 2. Production Diagnostic Checklist
> - [ ] Check covariate balance (Standardized Mean Difference $< 0.1$) after matching/weighting
> - [ ] Plot propensity overlap $e(X)$ for $T=1$ vs. $T=0$; clip or trim extreme weights
> - [ ] Prefer AIPW with cross-fitted ML nuisance models over single-model IPTW or OLS
> - [ ] Verify parallel pre-trends for DiD and first-stage $F > 10$ for IV

---

## Interview questions

> [!interview]
> **What does it mean for an estimator like AIPW to be "Doubly Robust"?**  
> AIPW combines a propensity score model $\hat{e}(x)$ and an outcome regression model $\hat{\mu}_t(x)$. It is mathematically consistent (asymptotically unbiased) if **either** $\hat{e}(x)$ is correctly specified **or** $\hat{\mu}_t(x)$ is correctly specified—you do not need both to be right simultaneously.

> [!interview]
> **What is the Positivity (Overlap) assumption, and how do you diagnose and fix violations in IPTW?**  
> Positivity requires $0 < P(T=1 \mid X=x) < 1$ for all $x$. If a subgroup almost always receives treatment ($e(x) \approx 0.999$), the few control units in that subgroup receive huge inverse weights ($1 / 0.001 = 1000$), causing massive variance. Diagnose by plotting histograms of $\hat{e}(X)$ for $T=1$ vs. $T=0$, and fix via **common-support trimming** (e.g., $e(x) \in [0.05, 0.95]$), weight stabilization/clipping, or **overlap weighting**.

> [!interview]
> **What are the three core assumptions of an Instrumental Variable (IV), and what population does IV estimate the effect for?**  
> 1) **Relevance:** $Z$ strongly affects treatment $T$ ($\text{Cov}(Z, T) \neq 0$, check first-stage $F > 10$). 2) **Exclusion Restriction:** $Z$ affects outcome $Y$ *only* through $T$ (no direct $Z \to Y$ path or confounding with $Y$). 3) **Monotonicity:** $Z$ never pushes someone *away* from $T$ (no defiers). Under these, IV estimates the **Local Average Treatment Effect (LATE)** for **compliers**, not the global ATE.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Estimating Effects from Observational Data Quiz](/practice/quiz/ml-priv-observational-effect-estimation/).

<details>
<summary><strong>1. What are the three core identifiability assumptions for observational ATE estimation under backdoor adjustment?</strong></summary>

**SUTVA (Consistency + No Interference)**, **Conditional Ignorability / Unconfoundedness** ($(Y(1), Y(0)) \perp T \mid X$), and **Positivity / Overlap** ($0 < P(T=1 \mid X=x) < 1$).
</details>

<details>
<summary><strong>2. What does the Rosenbaum–Rubin Propensity Score Theorem state?</strong></summary>

If unconfoundedness holds given $X$, then it also holds given the scalar propensity score $e(X) = P(T=1 \mid X)$: $(Y(1), Y(0)) \perp T \mid e(X)$.
</details>

<details>
<summary><strong>3. Why do extreme propensity scores ($\hat{e}(x) \approx 0.001$ or $0.999$) break standard IPTW?</strong></summary>

The inverse weights $1/\hat{e}(x)$ or $1/(1-\hat{e}(x))$ blow up to $1{,}000+$, causing a handful of outlier observations to dominate the entire ATE estimate and explode variance.
</details>

<details>
<summary><strong>4. When does Difference-in-Differences (DiD) fail even when pre-treatment baselines are different?</strong></summary>

DiD *allows* different baseline levels—it fails when the **Parallel Trends** assumption is violated (i.e., treated and control groups were already trending on different slopes before the intervention).
</details>

<details>
<summary><strong>5. What is the Wald / IV estimator for a binary instrument $Z$?</strong></summary>

$\hat{\tau}_{\text{Wald}} = \frac{\mathbb{E}[Y \mid Z=1] - \mathbb{E}[Y \mid Z=0]}{\mathbb{E}[T \mid Z=1] - \mathbb{E}[T \mid Z=0]}$ (reduced-form effect on $Y$ divided by first-stage effect on $T$).
</details>

<details>
<summary><strong>6. Why does AIPW still work if the outcome model $\hat{\mu}_t(x)$ is misspecified, provided $\hat{e}(x)$ is accurate?</strong></summary>

The IPTW residual correction terms $\frac{T_i(Y_i - \hat{\mu}_1)}{\hat{e}}$ and $\frac{(1-T_i)(Y_i - \hat{\mu}_0)}{1-\hat{e}}$ cancel out the outcome model's bias in expectation whenever $\hat{e}(x) = e(x)$.
</details>

## Summary

- **Propensity Scores & IPTW:** Conditioning or reweighting by $e(x) = P(T=1 \mid X=x)$ balances high-dimensional confounders, provided **positivity** ($0 < e(x) < 1$) holds.
- **Doubly Robust (AIPW):** Combines outcome regression and IPTW so the ATE remains consistent if *either* nuisance model is correctly specified.
- **Quasi-Experiments:** **Difference-in-Differences** handles time-invariant unmeasured confounding under parallel trends; **Instrumental Variables** isolate exogenous variation to recover LATE.
- **Up Next:** [Uplift Modelling and Heterogeneous Effects](../07-uplift-modelling-and-heterogeneous-effects/README.md) moves from population averages (ATE) to **individualized treatment effects (CATE)**—deciding *who* to treat.

---

Previous: [Causal Graphs and Adjustment](../05-causal-graphs-and-adjustment/README.md) · Next: [Uplift Modelling and Heterogeneous Effects](../07-uplift-modelling-and-heterogeneous-effects/README.md) · Track overview: [Track: Privacy and Causal Inference](../README.md)
