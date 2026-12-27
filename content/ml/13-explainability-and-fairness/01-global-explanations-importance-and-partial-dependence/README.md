# Global Explanations: Importance and Partial Dependence

<!-- hero: hld -->
**Track 13: Explainability & Fairness · Lesson 2 of 8** · Prerequisites: [Why Explain a Model](../00-why-explain-a-model/README.md)

> [!sixty]
> 1. **Permutation Feature Importance (PFI) measures loss increase, not causal importance.** Randomly shuffling feature $j$ on a held-out validation set breaks its link to $y$; computing PFI on the *training* set measures overfitting, not generalization signal.
> 2. **Correlated features split and distort PFI.** When $X_1$ and $X_2$ are strongly correlated, shuffling $X_1$ alone understates both features' importance and creates unrealistic off-manifold combinations $(x_1^{\text{perm}}, x_2)$.
> 3. **Partial Dependence Plots (PDP) average over the marginal distribution.** PDP shows the average model response as $X_S$ varies, but can cancel out opposite heterogeneous effects and extrapolate into empty data regions.
> 4. **ICE plots expose heterogeneity hidden by PDP.** Individual Conditional Expectation (ICE) plots draw one curve per sample instead of averaging, revealing subgroups with opposing slopes.
> 5. **Accumulated Local Effects (ALE) fix PDP's extrapolation bias.** By integrating local finite differences within conditional quantile bins, ALE avoids evaluating $f$ on impossible feature combinations.

## Roadmap

Global explanations summarize how a trained model $f(x)$ behaves across the entire data distribution rather than for a single prediction. Yet the two workhorses of global explainability—Permutation Feature Importance (PFI) and Partial Dependence Plots (PDP)—silently break down whenever features are correlated, producing flat curves or halved importance scores that mislead engineering decisions.

After this lecture you will be able to:
- Compute Permutation Feature Importance (PFI) on validation data and diagnose why training-set PFI is misleading.
- Derive Partial Dependence Plots (PDP) and Individual Conditional Expectation (ICE) curves and identify when averaging hides opposite effects.
- Explain why Accumulated Local Effects (ALE) eliminate off-manifold extrapolation under correlated features.
- Implement PFI, PDP, ICE, and 1D ALE from scratch in pure Python and compare their outputs on correlated data.

> [!key]
> PFI tells you *which* features the model relies on for loss reduction, PDP/ICE tell you *how* predictions change across feature values, and ALE keeps those effect curves on the true data manifold when features are correlated.

<!-- play: ml-fairness-tradeoff-lab -->

---

## Why This Matters

In production ML, global explanations are the first line of defense during model validation, feature pruning, and stakeholder sign-off:

1. **Feature Pruning Gone Wrong:** An insurance pricing team ran PFI on a 40-feature GBDT model and dropped `vehicle_age` because its PFI ranked 38th. Unknown to them, `vehicle_age` was $0.92$ correlated with `odometer_mileage`. Shuffling `vehicle_age` alone left `odometer_mileage` intact, so the tree compensated and reported near-zero importance—leading to an inconsistent pricing table when mileage was missing.
2. **Averaging Away Subgroup Risk:** A clinical readmission model's PDP for `blood_pressure` looked flat, convincing reviewers that blood pressure had no effect. In reality, ICE curves showed two equally sized patient subgroups with steep **opposite** slopes that canceled each other out in the PDP average.
3. **Impossible Extrapolations:** Evaluating a PDP for `square_footage = 5,000` paired with `bedrooms = 1` forces a housing model to predict in a region with zero training support, where tree leaves or neural nets extrapolate arbitrarily.

---

## 1. Architectural & Mathematical Foundations

### Permutation Feature Importance (PFI)

Let $\mathcal{D}_{\text{val}} = \{(x^{(i)}, y^{(i)})\}_{i=1}^n$ be a held-out validation dataset, $L(y, f(x))$ be a loss function (e.g., MSE or log-loss), and $e_{\text{orig}} = \frac{1}{n} \sum_{i=1}^n L(y^{(i)}, f(x^{(i)}))$.

For feature $j$, let $\tilde{X}^{(j)}$ be the dataset with column $j$ randomly permuted across rows (breaking $X_j \perp Y, X_{-j}$). The permutation importance is:
$$\text{PFI}_j = \mathbb{E}_{\pi}\!\left[\frac{1}{n} \sum_{i=1}^n L\!\left(y^{(i)}, f(x^{(i)}_{\pi, j})\right)\right] - e_{\text{orig}}$$
Averaging over $R$ random permutations reduces Monte Carlo variance and provides a standard error.

### Partial Dependence (PDP) vs. ICE vs. ALE

```mermaid
flowchart LR
    Data["Validation Data X"] --> Choice{"Correlated Features or\nHeterogeneous Effects?"}
    Choice -->|"Independent & Homogeneous"| PDP["PDP: Marginal Average\nE_X_C[ f(x_S, X_C) ]"]
    Choice -->|"Heterogeneous Subgroups"| ICE["ICE: Per-Sample Curves\nf(x_S, x_C^(i))"]
    Choice -->|"Strongly Correlated Features"| ALE["ALE: Conditional Bins\nIntegrate local deltas"]
```

Let $S$ be the target feature(s) (typically $|S| = 1$) and $C = \{1, \dots, d\} \setminus S$ be the complement features.

1. **Partial Dependence Function (PDP):**
$$\hat{f}_{S,\text{PDP}}(x_S) = \frac{1}{n} \sum_{i=1}^n f\!\left(x_S, x_C^{(i)}\right)$$
Notice that PDP replaces $x_S^{(i)}$ with a grid value $x_S$ for *every* sample $i$, implicitly assuming $X_S$ and $X_C$ are independent.

2. **Individual Conditional Expectation (ICE):**
Instead of averaging, ICE plots all $n$ individual curves:
$$\hat{f}_{S,\text{ICE}}^{(i)}(x_S) = f\!\left(x_S, x_C^{(i)}\right), \quad i = 1, \dots, n$$
Centered ICE (c-ICE) subtracts $\hat{f}_{S,\text{ICE}}^{(i)}(x_S^{\text{min}})$ so all curves start at $0$, making slope differences immediately visible.

3. **Accumulated Local Effects (ALE):**
Partition the range of $X_S$ into $K$ quantile intervals $[z_{k-1}, z_k]$ with $n_k$ samples in bin $k$. Within each bin $k$, replace $x_S^{(i)}$ only with the bin endpoints $z_k$ and $z_{k-1}$ (staying close to the conditional distribution $P(X_C \mid X_S)$):
$$\tilde{f}_{S,\text{ALE}}(x_S) = \sum_{k=1}^{k(x_S)} \frac{1}{n_k} \sum_{i: x_S^{(i)} \in (z_{k-1}, z_k]} \Big[f(z_k, x_C^{(i)}) - f(z_{k-1}, x_C^{(i)})\Big]$$
Finally, center $\hat{f}_{S,\text{ALE}}(x_S) = \tilde{f}_{S,\text{ALE}}(x_S) - \frac{1}{n}\sum_{i=1}^n \tilde{f}_{S,\text{ALE}}(x_S^{(i)})$ so the mean effect is zero.

> [!model]
> Think of **PDP** as asking: *"If everyone in the city suddenly had feature $x_S$, what would the average prediction be?"* Think of **ALE** as asking: *"Among people who actually have $X_S$ near $z$, how much does nudging $X_S$ across a small bin change the prediction?"*

### Hand-Worked Numeric Example: ICE Cancellation in PDP

Suppose $f(x_1, x_2) = x_1 \cdot x_2$ on 2 samples: $x^{(1)} = (1, +2)$ and $x^{(2)} = (1, -2)$.
- Evaluate PDP at $x_1 = 0, 1, 2$:
  - $\hat{f}_{\text{PDP}}(0) = \frac{1}{2}(0\cdot 2 + 0\cdot (-2)) = 0$
  - $\hat{f}_{\text{PDP}}(1) = \frac{1}{2}(1\cdot 2 + 1\cdot (-2)) = 0$
  - $\hat{f}_{\text{PDP}}(2) = \frac{1}{2}(2\cdot 2 + 2\cdot (-2)) = 0$
- The PDP is identically $0$ everywhere! Yet the ICE curves are $\hat{f}^{(1)}(x_1) = 2x_1$ (slope $+2$) and $\hat{f}^{(2)}(x_1) = -2x_1$ (slope $-2$). Only ICE reveals the strong interaction.

> [!pitfall]
> **Computing PFI on the training set.** A heavily overfit model memorizes training noise using spurious features. Shuffling those features on the training set causes a massive jump in training loss, falsely ranking noise features as top predictors. Always compute PFI on a held-out validation or test set.

### Comparison Table: PFI vs. PDP vs. ICE vs. ALE

| Method | Output Type | Handles Interactions? | Safe Under Correlated Features? | Main Failure Mode |
| :--- | :--- | :--- | :--- | :--- |
| **PFI** | Scalar importance per feature | Includes interaction loss | **No** (understates correlated pairs; off-manifold) | Correlated features & training-set overfitting |
| **PDP** | 1D/2D average curve | **No** (averages them out) | **No** (integrates over marginal $P(X_C)$) | Heterogeneous slope cancellation & extrapolation |
| **ICE** | $n$ per-sample curves | **Yes** (visible as diverging curves) | **No** (still evaluates off-manifold grid points) | Visual clutter for large $n$; extrapolation |
| **ALE** | 1D/2D centered effect curve | Separates main effect | **Yes** (uses conditional bins) | Sensitivity to too many/too few quantile bins $K$ |

---

## 2. Production Implementation & Try It Live

In production pipelines, engineers run PFI with multiple random repeats ($R \ge 5$) to report mean $\pm$ std importance, and pair PDP with ICE (or ALE when $\max_{k \ne j} |\rho_{jk}| > 0.5$) to catch extrapolation and heterogeneity.

### Try It Live (Browser Python)

This pure-Python script generates correlated features ($X_2 \approx X_1 + \epsilon$), trains a simple predictor $f(x_1, x_2) = 2 x_1 + 2 x_2$, and compares **PFI** (showing how correlation splits importance), **PDP**, **ICE**, and **1D ALE**.

```python
import math
import random
import statistics

random.seed(7)

# Generate correlated data: x1 ~ N(0,1), x2 = 0.95*x1 + noise
n = 300
X = []
y = []
for _ in range(n):
    x1 = random.gauss(0.0, 1.0)
    x2 = 0.95 * x1 + random.gauss(0.0, 0.15)
    target = 2.0 * x1 + 2.0 * x2 + random.gauss(0.0, 0.2)
    X.append([x1, x2])
    y.append(target)

def model(row):
    # True learned model: f(x1, x2) = 2*x1 + 2*x2
    return 2.0 * row[0] + 2.0 * row[1]

def mse(preds, targets):
    return sum((p - t) ** 2 for p, t in zip(preds, targets)) / len(targets)

# 1. Permutation Feature Importance (5 repeats)
base_loss = mse([model(r) for r in X], y)
for j, name in enumerate(["x1", "x2"]):
    deltas = []
    for _ in range(5):
        col = [r[j] for r in X]
        random.shuffle(col)
        perm_preds = []
        for i, r in enumerate(X):
            r_perm = list(r)
            r_perm[j] = col[i]
            perm_preds.append(model(r_perm))
        deltas.append(mse(perm_preds, y) - base_loss)
    print(f"PFI({name}): mean={statistics.mean(deltas):.3f}, std={statistics.stdev(deltas):.3f}")

# 2. PDP vs ICE at grid points for x1
grid = [-1.5, 0.0, 1.5]
for g in grid:
    ice_vals = [model([g, r[1]]) for r in X]
    print(f"PDP(x1={g:+.1f}) = {statistics.mean(ice_vals):+.3f} | ICE[0]={ice_vals[0]:+.3f}, ICE[1]={ice_vals[1]:+.3f}")

# 3. 1D ALE for x1 using 5 quantile bins
xs_sorted = sorted(r[0] for r in X)
K = 5
edges = [xs_sorted[int(k * (n - 1) / K)] for k in range(K + 1)]
bin_effects = []
bin_counts = []
for k in range(K):
    lo, hi = edges[k], edges[k + 1]
    in_bin = [r for r in X if (lo <= r[0] <= hi if k == 0 else lo < r[0] <= hi)]
    if not in_bin:
        bin_effects.append(0.0)
        bin_counts.append(0)
        continue
    diffs = [model([hi, r[1]]) - model([lo, r[1]]) for r in in_bin]
    bin_effects.append(statistics.mean(diffs))
    bin_counts.append(len(in_bin))

cum = [0.0]
for eff in bin_effects:
    cum.append(cum[-1] + eff)
# Center ALE by sample-weighted average across bins
mean_ale = sum(c * ((cum[k] + cum[k + 1]) / 2.0) for k, c in enumerate(bin_counts)) / n
centered_ale = [val - mean_ale for val in cum]
print("ALE(x1) bin boundaries:", [round(e, 2) for e in edges])
print("ALE(x1) centered values:", [round(v, 3) for v in centered_ale])
```

---

## 3. Common Pitfalls & Case Study

### Common Pitfalls

1. **Ignoring Feature Correlation in PFI:** If two features are $0.95$ correlated, individual PFI shrinks for both. Use **grouped permutation** (shuffle correlated clusters together) or **conditional permutation** ($X_j \mid X_{-j}$).
2. **Reading PDP Without ICE:** A flat PDP can hide strong interactions. Always overlay at least a random sample of 50–100 centered ICE curves.
3. **Too Many ALE Bins:** Setting $K=100$ on $n=300$ samples leaves $3$ samples per bin, making the accumulated differences noisy and jagged.

### Case Study: Fixing a Misleading Pricing Audit

A fintech underwriting team used PDP on `monthly_income` and `requested_loan_amount`, which had Pearson correlation $\rho = 0.84$. Their PDP showed `requested_loan_amount` had almost no effect above \$50k because the marginal grid paired \$50k loans with low-income applicants, hitting a hard debt-to-income cap in the GBDT. Switching to 1D ALE with $K=10$ quantile bins kept loan amounts paired with realistic incomes in each bin, accurately recovering the monotonic risk curve and passing the internal model-risk committee audit.

---

> [!cheatsheet] Global Explanations: PFI, PDP, ICE & ALE — Master Cheat Sheet
> ### 1. Method Formulas & Intuitions
> - **PFI:** $\text{PFI}_j = L_{\text{perm}, j} - L_{\text{orig}}$ on held-out validation data.
> - **PDP:** $\hat{f}_{S,\text{PDP}}(x_S) = \frac{1}{n}\sum_i f(x_S, x_C^{(i)})$ (marginal average).
> - **ICE:** $\hat{f}_{S,\text{ICE}}^{(i)}(x_S) = f(x_S, x_C^{(i)})$ (one curve per sample; reveals interactions).
> - **ALE:** Accumulates local differences $f(z_k, x_C^{(i)}) - f(z_{k-1}, x_C^{(i)})$ inside conditional quantile bins.
>
> ### 2. Global Audit Checklist
> - [ ] Run PFI on held-out validation data with $\ge 5$ repeats and report mean $\pm$ std
> - [ ] Check feature correlation matrix; group or use conditional PFI if $|\rho| > 0.5$
> - [ ] Pair every PDP with centered ICE curves to check for heterogeneous slopes
> - [ ] Use ALE instead of PDP whenever features are strongly correlated

---

## Interview questions

> [!interview]
> **Why should Permutation Feature Importance (PFI) always be computed on a validation or test set rather than the training set?**  
> An overfit model can memorize training-set noise using uninformative features. Shuffling those features on the training set increases training error and makes noise features appear important, whereas validation-set PFI measures true reliance on generalizable signal.

> [!interview]
> **How can a Partial Dependence Plot (PDP) appear completely flat even when a feature has a huge impact on predictions?**  
> When the feature participates in a strong interaction (e.g., $f(x_1, x_2) = x_1 x_2$ where $x_2$ is positive for half the population and negative for the other half), averaging across all samples causes the positive and negative slopes to cancel out. ICE plots expose this immediately.

> [!interview]
> **Why does ALE outperform PDP when features are strongly correlated?**  
> PDP evaluates $f(x_S, x_C^{(i)})$ across the marginal distribution of $X_C$, creating unrealistic off-manifold combinations (like 1 bedroom with 5,000 sq ft). ALE only perturbs $X_S$ across small quantile bin edges $[z_{k-1}, z_k]$ for samples already inside that bin, respecting the conditional distribution $P(X_C \mid X_S)$.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Global Explanations Quiz](/practice/quiz/ml-xai-global-pfi-pdp-ale/).

<details>
<summary><strong>1. What happens to PFI scores when two identical or 0.99-correlated features are both present in a model?</strong></summary>

The importance is split between them (or diminished for each individually), because when one feature is shuffled, the model still has access to nearly the same information from its correlated twin.
</details>

<details>
<summary><strong>2. What is the difference between a PDP curve and an ICE plot?</strong></summary>

An ICE plot draws one curve $f(x_S, x_C^{(i)})$ per individual sample, while a PDP is the pointwise average of all $n$ ICE curves.
</details>

<details>
<summary><strong>3. Why are centered ICE (c-ICE) plots useful?</strong></summary>

Subtracting each curve's baseline value at $x_S^{\min}$ aligns all curves at zero on the left, making differences in slope (heterogeneous interactions) easy to spot visually.
</details>

<details>
<summary><strong>4. How does ALE avoid the extrapolation problem of PDP?</strong></summary>

ALE computes finite differences $f(z_k, x_C^{(i)}) - f(z_{k-1}, x_C^{(i)})$ only for samples whose $x_S^{(i)}$ actually lies in bin $(z_{k-1}, z_k]$, keeping $x_C^{(i)}$ consistent with that neighborhood.
</details>

<details>
<summary><strong>5. What is a practical downside of choosing too many quantile bins K in 1D ALE?</strong></summary>

Each bin contains very few samples ($n_k$ is small), increasing variance and making the accumulated ALE curve noisy and jagged.
</details>

<details>
<summary><strong>6. True or False: A feature with PFI = 0 on a validation set is guaranteed to have zero causal relationship with the target in reality.</strong></summary>

False. PFI = 0 only means the trained model $f$ does not suffer extra validation loss when that single feature is shuffled (for example, because $f$ ignored it or relied on a correlated proxy).
</details>

## Summary

- **PFI:** Measures validation loss increase upon shuffling feature $j$; always run on held-out data and watch for correlation dilution.
- **PDP & ICE:** PDP averages $f(x_S, x_C^{(i)})$ over all samples; ICE plots individual curves to expose heterogeneous interactions that PDP averages away.
- **ALE:** Integrates local finite differences within conditional quantile bins, avoiding off-manifold extrapolation under correlated features.
- **Up Next:** [SHAP Values](../02-shap-values/README.md) introduces game-theoretic Shapley attributions for unified local and global explanations.

---

Previous: [Why Explain a Model](../00-why-explain-a-model/README.md) · Next: [SHAP Values](../02-shap-values/README.md) · Track overview: [Track: Explainability and Fairness](../README.md)
