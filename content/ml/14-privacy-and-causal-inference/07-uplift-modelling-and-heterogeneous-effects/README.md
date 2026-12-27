# Uplift Modelling and Heterogeneous Effects

<!-- hero: hld -->
**Track 14: Privacy & Causal Inference · Lesson 8 of 8** · Prerequisites: [Estimating Effects from Observational Data](../06-estimating-effects-from-observational-data/README.md), [Track 04: Decision Trees and Gradient Boosting](../../04-decision-trees-and-gradient-boosting/README.md)

> [!sixty]
> 1. **Uplift modelling estimates $\tau(x) = \mathbb{E}[Y(1) - Y(0) \mid X=x]$ (CATE), not outcome probability $P(Y=1 \mid X=x)$.** Targeting users with the highest churn risk wastes budget on **Lost Causes** and **Sure Things**—and can even trigger **Sleeping Dogs** ($\tau(x) < 0$).
> 2. **Meta-learners turn any supervised ML model into a CATE estimator.** **S-Learner** fits one model $\hat{\mu}(x, t)$ (risks regularizing $T$ away); **T-Learner** fits separate models $\hat{\mu}_1(x), \hat{\mu}_0(x)$ (high variance on imbalanced arms).
> 3. **X-Learner and R-Learner (Double ML) fix S/T-Learner flaws.** **X-Learner** imputes individual treatment effects and weights by $\hat{e}(x)$, excelling under treatment-arm imbalance; **R-Learner** uses Robinson orthogonalization ($\tilde{Y} \approx \tau(X)\tilde{T}$) to isolate CATE from complex baseline outcomes.
> 4. **Causal Forests use "honest" splitting.** Using one subsample to choose tree splits and a disjoint subsample to estimate leaf CATEs prevents overfitting noisy treatment differences.
> 5. **You cannot evaluate uplift with ROC-AUC.** Individual counterfactuals are unobserved, so evaluate uplift models on held-out randomized/unconfounded data using **Qini curves**, **AUUC**, and **Uplift@k**.

## Roadmap

Average Treatment Effect (ATE) tells you whether a drug, discount, or retention email works *on average*. Yet in production, treatments are rarely uniform: a $20\%$-off coupon might persuade price-sensitive users to buy ($\tau = +0.18$), do nothing for loyalists ($\tau = 0$), and remind dormant users to cancel their subscription ($\tau = -0.10$, **Sleeping Dogs**). **Uplift Modelling** estimates **Conditional Average Treatment Effects (CATE)** so you treat only the right users.

After this lecture you will be able to:
- Segment users into the **Four Uplift Quadrants** (**Persuadables**, **Sure Things**, **Lost Causes**, **Sleeping Dogs**) and explain why churn-score targeting fails.
- Implement and compare **S-Learner**, **T-Learner**, **X-Learner**, and **R-Learner / Double ML (DML)** meta-learners.
- Explain how **Honest Causal Forests** prevent overfitting heterogeneous treatment effects.
- Evaluate uplift models using **Qini Curves**, **AUUC (Area Under Uplift Curve)**, and **Uplift@k** instead of standard classification metrics.

> [!key]
> High churn probability does not mean high uplift: a retention campaign should target **Persuadables** (high $\tau(x) = P(Y(1)=1 \mid x) - P(Y(0)=1 \mid x)$), not users with high baseline churn $P(Y=1 \mid x)$.

<!-- play: ml-causal-confounder-lab -->

---

## Why This Matters

In 2021, a subscription streaming service launched a "We Miss You" win-back email campaign offering a 1-month discount. Their ML team targeted the top 20% of users ranked by a **churn-prediction model** ($P(\text{churn} \mid X)$).

When they measured the campaign against a randomized holdout group, overall retention *dropped* by $-1.4\%$ while discount costs surged! Why?
- Many high-risk users were **Sleeping Dogs**—quietly paying for forgotten subscriptions. Receiving the win-back email reminded them they weren't watching, prompting them to click "Cancel Subscription" immediately!
- Meanwhile, **Persuadables** (moderate-risk users who would stay if offered a discount) were ranked too low by the raw churn model and never received the offer.

Switching from churn-risk targeting to an **X-Learner uplift model** evaluated by **Qini coefficient** turned the campaign from $-1.4\%$ net loss into $+3.1\%$ net retention lift while cutting promotional spend by $45\%$.

---

## 1. Architectural & Mathematical Foundations

### The Four Uplift Quadrants

For a binary positive outcome $Y \in \{0, 1\}$ (e.g., retention or conversion) and treatment $T \in \{0, 1\}$:

| Quadrant | $Y_i(1)$ (Treated) | $Y_i(0)$ (Control) | True Effect $\tau_i$ | Optimal Action |
| :--- | :---: | :---: | :---: | :--- |
| **Persuadables** | $1$ | $0$ | **$+1$** | **Treat!** (Incremental value) |
| **Sure Things** | $1$ | $1$ | $0$ | Do not treat (save cost) |
| **Lost Causes** | $0$ | $0$ | $0$ | Do not treat (save cost) |
| **Sleeping Dogs** | $0$ | $1$ | **$-1$** | **Never treat!** (Hurts outcome) |

Our goal is to estimate the **CATE**:

$$\tau(x) = \mathbb{E}\big[Y(1) - Y(0) \mid X = x\big] = \mu_1(x) - \mu_0(x)$$

### Meta-Learners (Künzel et al., 2019; Nie & Wager, 2021)

```mermaid
flowchart LR
    D["Data (X, T, Y)"] --> S["S-Learner\n1 model mu(x, t)\nRisk: drops T"]
    D --> T["T-Learner\n2 models mu_1(x), mu_0(x)\nRisk: arm imbalance"]
    D --> X["X-Learner\nImpute D1, D0 -> tau_1, tau_0\nWeight by e(x)"]
    D --> R["R-Learner / DML\nResidualize Y~ and T~\nRegress Y~ on T~ * tau(x)"]
```

> [!model]
> Think of **T-Learner vs. R-Learner (Double ML)** like **weighing a small diamond**:
> - **T-Learner** weighs a heavy truck *with* the diamond ($\hat{\mu}_1(x)$) and another truck *without* the diamond ($\hat{\mu}_0(x)$) and subtracts them—any tiny scale error in weighing the trucks swamps the diamond!
> - **R-Learner** first subtracts out the truck weight from both outcome ($Y - \hat{m}(x)$) and treatment ($T - \hat{e}(x)$), then directly fits $\tau(x)$ on the clean residuals.

1. **S-Learner (Single Learner):** Train one model $\hat{\mu}(x, t) \approx \mathbb{E}[Y \mid X=x, T=t]$; predict $\hat{\tau}(x) = \hat{\mu}(x, 1) - \hat{\mu}(x, 0)$.
   - *Flaw:* Tree/regularized models can ignore $T$ if baseline $X$ explains most variance in $Y$, shrinking $\hat{\tau}(x) \to 0$.
2. **T-Learner (Two Learners):** Train $\hat{\mu}_1(x)$ on $T=1$ and $\hat{\mu}_0(x)$ on $T=0$; predict $\hat{\tau}(x) = \hat{\mu}_1(x) - \hat{\mu}_0(x)$.
   - *Flaw:* If $T=1$ has far fewer samples than $T=0$, $\hat{\mu}_1(x)$ overfits or underfits differently from $\hat{\mu}_0(x)$, creating spurious differences.
3. **X-Learner:**
   - Step 1: Fit $\hat{\mu}_0(x)$ and $\hat{\mu}_1(x)$ (as in T-Learner).
   - Step 2: Impute pseudo-effects: $\tilde{D}_i^1 = Y_i^1 - \hat{\mu}_0(X_i^1)$ for treated, $\tilde{D}_i^0 = \hat{\mu}_1(X_i^0) - Y_i^0$ for control.
   - Step 3: Fit $\hat{\tau}_1(x)$ on $\tilde{D}^1$ and $\hat{\tau}_0(x)$ on $\tilde{D}^0$; combine via propensity weighting:
     $$\hat{\tau}(x) = g(x)\hat{\tau}_0(x) + (1 - g(x))\hat{\tau}_1(x), \quad g(x) \approx \hat{e}(x)$$
4. **R-Learner / Double ML (Robinson Orthogonalization):**
   Estimate $\hat{m}(x) = \mathbb{E}[Y \mid X=x]$ and $\hat{e}(x) = P(T=1 \mid X=x)$ via **cross-fitting**, then minimize:
   $$\hat{\tau} = \arg\min_{\tau} \sum_{i=1}^N \Big[ \big(Y_i - \hat{m}(X_i)\big) - \tau(X_i)\big(T_i - \hat{e}(X_i)\big) \Big]^2$$

#### Hand-Worked Numeric Example: Qini Curve & Uplift@k

Suppose a held-out RCT test set has $100$ treated ($N_T = 100$) and $100$ control ($N_C = 100$) users. We rank all $200$ users by predicted uplift $\hat{\tau}(x)$ from highest to lowest and inspect the **top 20% ($k = 40$ users)**:
- Inside the top 20%: $22$ treated users ($14$ converted) and $18$ control users ($4$ converted).
- Treated conversion rate in top 20%: $14 / 22 = 63.6\%$.
- Control conversion rate in top 20%: $4 / 18 = 22.2\%$.
- **Uplift@20%:** $63.6\% - 22.2\% = \mathbf{+41.4\text{ percentage points}}$.
- **Qini gain at $k$:** $Q(k) = Y_T(k) - Y_C(k) \cdot \frac{N_T(k)}{N_C(k)} = 14 - 4 \cdot \frac{22}{18} = 14 - 4.89 = \mathbf{+9.11}$ incremental conversions above random!

### Evaluating Uplift: Why Standard ML Metrics Fail

> [!pitfall]
> Never evaluate an uplift model using **ROC-AUC on $Y$** or **RMSE on $Y$**. Because individual counterfactuals $Y_i(1) - Y_i(0)$ are never observed, you must rank a held-out test set by $\hat{\tau}(x)$ and measure **group-level incremental gain** across deciles using **Qini Curves / AUUC**.

---

## 2. Production Implementation & Try It Live

### Try It Live (Browser Python)

This pure-Python script simulates a heterogeneous treatment dataset where:
- Users with $x_1 > 0$ are **Persuadables** ($\tau(x) = +0.35$),
- Users with $x_1 < -0.5$ are **Sleeping Dogs** ($\tau(x) = -0.25$),
- Baseline outcome depends strongly on $x_2$ (unrelated to treatment effect).

It fits a **T-Learner** and an **R-Learner (Double ML)** with simple linear models, then evaluates **Uplift@30%** and **Qini Score** on a held-out test set—comparing uplift targeting against naive baseline-outcome targeting:

```python
import math
import random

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
        div = aug[col][col] + 1e-12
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

def make_uplift_data(n=2000, seed=42):
    rng = random.Random(seed)
    rows = []
    for _ in range(n):
        x1 = rng.gauss(0, 1)  # Drives heterogeneous treatment effect
        x2 = rng.gauss(0, 1)  # Strong baseline outcome driver, zero CATE effect
        t = 1 if rng.random() < 0.5 else 0
        # True CATE: tau(x) = 0.25 * x1 + 0.05 (positive for x1 > -0.2, negative below!)
        tau_true = 0.25 * x1 + 0.05
        y = 1.5 * x2 + tau_true * t + rng.gauss(0, 0.4)
        rows.append(([1.0, x1, x2], t, y, tau_true))
    return rows

def qini_and_uplift_at_k(rows, scores, frac=0.30):
    paired = sorted(zip(scores, rows), key=lambda p: p[0], reverse=True)
    k = int(len(paired) * frac)
    top = [r for _, r in paired[:k]]
    t1 = [y for _, t, y, _ in top if t == 1]
    t0 = [y for _, t, y, _ in top if t == 0]
    uplift_k = (sum(t1) / len(t1)) - (sum(t0) / len(t0))

    # Cumulative Qini gain area over 10 deciles
    qini_area = 0.0
    n_tot_t = sum(1 for _, t, _, _ in rows if t == 1)
    n_tot_c = len(rows) - n_tot_t
    overall_ate = (sum(y for _, t, y, _ in rows if t == 1) / n_tot_t) - (sum(y for _, t, y, _ in rows if t == 0) / n_tot_c)
    for d in range(1, 11):
        m = int(len(paired) * (d / 10.0))
        sub = [r for _, r in paired[:m]]
        yt = sum(y for _, t, y, _ in sub if t == 1)
        yc = sum(y for _, t, y, _ in sub if t == 0)
        nt = sum(1 for _, t, _, _ in sub if t == 1)
        nc = max(1, len(sub) - nt)
        q_model = yt - yc * (nt / nc)
        q_rand = overall_ate * nt
        qini_area += (q_model - q_rand) / 10.0
    return uplift_k, qini_area

train = make_uplift_data(2000, seed=1)
test = make_uplift_data(2000, seed=2)

# T-Learner
w1 = fit_ols([x for x, t, _, _ in train if t == 1], [y for _, t, y, _ in train if t == 1])
w0 = fit_ols([x for x, t, _, _ in train if t == 0], [y for _, t, y, _ in train if t == 0])
t_scores = [dot(w1, x) - dot(w0, x) for x, _, _, _ in test]

# R-Learner (Robinson orthogonalization: m(x)=E[Y|X], e(x)=0.5, regress Y_res on X * T_res)
wm = fit_ols([x for x, _, _, _ in train], [y for _, _, y, _ in train])
r_X = [[xi * (t - 0.5) for xi in x] for x, t, _, _ in train]
r_Y = [y - dot(wm, x) for x, _, y, _ in train]
w_tau = fit_ols(r_X, r_Y)
r_scores = [dot(w_tau, x) for x, _, _, _ in test]

# Baseline outcome score (naive churn/conversion targeting)
base_scores = [dot(w0, x) for x, _, _, _ in test]

for name, sc in [
    ("Naive Baseline Risk mu0(x)", base_scores),
    ("T-Learner Uplift", t_scores),
    ("R-Learner (Double ML)", r_scores),
]:
    up30, qini = qini_and_uplift_at_k(test, sc, frac=0.30)
    print(f"{name:26s} | Uplift@30%={up30:+.4f} | Qini_vs_Random={qini:+.2f}")
```

---

## 3. Common Pitfalls & Case Study

### Honest Causal Forests & Production Pitfalls

1. **Overfitting Treatment Heterogeneity:** Standard decision trees split on whichever feature maximizes difference in $\hat{\tau}$ between left and right children—easily mistaking outcome noise for heterogeneous uplift. **Honest Causal Trees** (Athey & Imbens, 2016) split the training data in half: Part A chooses the tree structure, and Part B estimates the leaf CATEs.
2. **Treatment Imbalance in T-Learners:** If only 5% of users were treated in historical logs, $\hat{\mu}_1(x)$ is heavily regularized while $\hat{\mu}_0(x)$ is complex. Subtracting them creates fake heterogeneity driven purely by regularization mismatch! Use **X-Learner** or **R-Learner** instead.
3. **Policy Value vs. Ranking:** If treating a user costs $c = \$2$ and a conversion is worth $v = \$20$, only treat users with $\hat{\tau}(x) \cdot v > c$ (i.e., $\hat{\tau}(x) > 0.10$).

### Case Study: Retention Coupon Optimization with X-Learner + Qini Evaluation

An e-commerce subscription business had a $10\%$ discount budget for 500k monthly active subscribers.
- **Before (Churn Model):** Targeted top 10% churn-risk users. Net retention lift was `+0.2%` (many targeted users were Lost Causes or Sleeping Dogs).
- **After (X-Learner):** Trained with cross-fitted gradient-boosted trees on historical randomized holdout data, evaluated via **Qini curve** and **Uplift@10%**.
- **Result:** Uplift@10% jumped to `+5.8%`, **Sleeping Dogs** ($\hat{\tau}(x) < -0.02$) were explicitly suppressed from all campaigns, and net annual recurring revenue increased by $\$1.9\text{M}$.

---

> [!cheatsheet] Uplift Modelling & CATE — Master Cheat Sheet
> ### 1. Core Equations & Meta-Learners
> - **CATE:** $\tau(x) = \mathbb{E}[Y(1) - Y(0) \mid X = x]$.
> - **S-Learner:** $\hat{\tau}(x) = \hat{\mu}(x, 1) - \hat{\mu}(x, 0)$ (can drop weak $T$).
> - **T-Learner:** $\hat{\tau}(x) = \hat{\mu}_1(x) - \hat{\mu}_0(x)$ (sensitive to arm imbalance).
> - **X-Learner:** Impute $\tilde{D}^1, \tilde{D}^0$, fit $\hat{\tau}_1, \hat{\tau}_0$, blend with propensity $\hat{e}(x)$.
> - **R-Learner (DML):** Minimize $\sum \big[(Y_i - \hat{m}(X_i)) - \tau(X_i)(T_i - \hat{e}(X_i))\big]^2$.
>
> ### 2. Uplift Evaluation
> - **Qini Gain at $k$:** $Q(k) = Y_T(k) - Y_C(k)\frac{N_T(k)}{N_C(k)}$.
> - **Metrics:** **Qini curve / AUUC**, **Uplift@k**, and **Expected Policy Value** $\mathbb{E}[\hat{\tau}(x)\cdot v - c]$.
>
> ### 3. Production Checklist
> - [ ] Never target by raw outcome probability $P(Y \mid X)$ when Sleeping Dogs or Sure Things exist
> - [ ] Use X-Learner or R-Learner (with cross-fitting) when treatment arms are imbalanced
> - [ ] Use Honest splitting in Causal Forests to avoid overfitting treatment noise
> - [ ] Evaluate on held-out randomized (or AIPW-scored) data using Qini / AUUC, not ROC-AUC

---

## Interview questions

> [!interview]
> **Why does targeting the highest-risk churn users often fail in retention campaigns, and how does uplift modelling fix this?**  
> A churn model predicts $P(\text{churn} \mid X)$, which ranks **Lost Causes** (will churn regardless) and **Sleeping Dogs** (quietly paying until reminded to cancel) at the top. Uplift modelling estimates $\tau(x) = P(\text{retain} \mid T=1, X=x) - P(\text{retain} \mid T=0, X=x)$, isolating **Persuadables** who only stay because of the intervention and suppressing Sleeping Dogs.

> [!interview]
> **Compare S-Learner, T-Learner, X-Learner, and R-Learner. When does each fail?**  
> **S-Learner** fits one model $\mu(x, t)$ and can regularize $T$ away when $X$ dominates. **T-Learner** fits separate $\mu_1, \mu_0$ models and suffers high variance or regularization mismatch when one treatment arm is much smaller. **X-Learner** fixes arm imbalance via imputed pseudo-effects weighted by propensity $\hat{e}(x)$. **R-Learner (DML)** residualizes both $Y$ and $T$ via cross-fitting, isolating $\tau(x)$ cleanly even when baseline outcome $\mu_0(x)$ is highly complex.

> [!interview]
> **How do you evaluate an uplift model offline when you never observe both $Y_i(1)$ and $Y_i(0)$ for the same user?**  
> On a held-out randomized (or unconfounded) test set, sort users by predicted uplift $\hat{\tau}(x)$ descending, and compare the observed treated vs. control outcome rate within each top-$k\%$ bucket (**Uplift@k**). Plotting cumulative incremental conversions $Q(k) = Y_T(k) - Y_C(k)\frac{N_T(k)}{N_C(k)}$ against population fraction yields the **Qini curve** and **AUUC** (Area Under Uplift Curve).

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Uplift Modelling and Heterogeneous Effects Quiz](/practice/quiz/ml-priv-uplift-heterogeneous-effects/).

<details>
<summary><strong>1. What are the four customer quadrants in uplift modelling, and which one should receive treatment?</strong></summary>

**Persuadables** ($\tau > 0$), **Sure Things** ($\tau = 0$, always positive), **Lost Causes** ($\tau = 0$, always negative), and **Sleeping Dogs** ($\tau < 0$). Only **Persuadables** should be treated.
</details>

<details>
<summary><strong>2. Why can an S-Learner underestimate treatment effect $\tau(x)$?</strong></summary>

If the treatment indicator $T$ has weaker predictive power than baseline features $X$, tree splits or L1/L2 regularization may ignore $T$ completely, predicting $\hat{\tau}(x) = 0$.
</details>

<details>
<summary><strong>3. When does an X-Learner significantly outperform a T-Learner?</strong></summary>

When one treatment arm is much smaller than the other (e.g., 5% treated vs. 95% control), because X-Learner borrows strength from the larger arm's outcome model via imputed treatment effects and propensity weighting.
</details>

<details>
<summary><strong>4. What makes a Causal Forest "honest"?</strong></summary>

It uses one disjoint subsample of training data to determine the tree's split structure and a separate subsample to estimate leaf-level CATEs, preventing overfitting to noisy treatment differences.
</details>

<details>
<summary><strong>5. Why can't you use standard ROC-AUC on $Y$ to select the best uplift model?</strong></summary>

ROC-AUC measures how well a model predicts the *level* of $Y$, not the *causal difference* $Y(1) - Y(0)$. A model that ignores treatment completely can have high ROC-AUC on $Y$ and zero uplift value.
</details>

<details>
<summary><strong>6. If a marketing email costs $\$1$ and a conversion yields $\$25$, what is the minimum predicted uplift $\hat{\tau}(x)$ required to profitably treat a user?</strong></summary>

$\hat{\tau}(x) \cdot \$25 > \$1 \implies \hat{\tau}(x) > 0.04$ (4 percentage points).
</details>

## Summary

- **CATE $\tau(x) = \mathbb{E}[Y(1) - Y(0) \mid X=x]$** shifts focus from "who will convert/churn?" to "who will *change behavior* because of treatment?"
- **Meta-Learners:** Choose **X-Learner** for imbalanced arms and **R-Learner (Double ML)** when baseline outcomes are complex; use **Honest Causal Forests** for non-parametric CATE.
- **Uplift Evaluation:** Use **Qini curves**, **AUUC**, and **Uplift@k** on held-out randomized data, plus **policy value** thresholds when treatments have costs.
- **Track Wrap-Up:** Across Track 14, you have moved from diagnosing **model data leakage** and defending with **DP / DP-SGD / Federated Learning**, to **Causal DAGs**, **Doubly Robust observational estimation**, and **individualized Uplift decisioning**.

---

Previous: [Estimating Effects from Observational Data](../06-estimating-effects-from-observational-data/README.md) · Track overview: [Track: Privacy and Causal Inference](../README.md)
