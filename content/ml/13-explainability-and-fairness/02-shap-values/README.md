# SHAP Values

<!-- hero: hld -->
**Track 13: Explainability & Fairness · Lesson 3 of 8** · Prerequisites: [Global Explanations: Importance and Partial Dependence](../01-global-explanations-importance-and-partial-dependence/README.md)

> [!sixty]
> 1. **SHAP unifies local attributions via cooperative game theory.** Each feature is a player; Shapley values are the *unique* attribution method satisfying Efficiency, Symmetry, Dummy, and Additivity.
> 2. **Efficiency guarantees exact additivity.** Individual feature attributions sum exactly to the prediction difference from the baseline: $\phi_0 + \sum_{j=1}^d \phi_j = f(x)$.
> 3. **Exact Shapley computation is $O(2^d)$, so approximations matter.** KernelSHAP uses weighted linear regression over coalition subsets; TreeSHAP exploits tree structure to compute exact values in $O(T L D^2)$ polynomial time.
> 4. **Interventional vs. Observational (Tree-Path) SHAP answer different questions.** Interventional SHAP (`feature_perturbation="interventional"`) breaks feature correlations to reflect what the model *explicitly* uses; observational/conditional SHAP credits correlated proxies even if the model never splits on them.
> 5. **Global SHAP summaries aggregate local attributions.** Mean $|\phi_j|$ ranks global impact, while SHAP dependence plots reveal nonlinearities and pairwise interactions.

## Roadmap

When a credit model rejects an applicant with a score of 0.18 against a base rate of 0.50, stakeholders demand an exact accounting: *how much of that $-0.32$ gap came from `debt_to_income`, `credit_history`, or `inquiries`?* Arbitrary heuristics double-count correlated features or fail to sum to the prediction. Shapley Additive exPlanations (SHAP) solve this with a unique mathematical guarantee from cooperative game theory.

After this lecture you will be able to:
- State the four Shapley axioms (Efficiency, Symmetry, Dummy, Additivity) and compute exact Shapley values by hand on a 2- or 3-feature coalition game.
- Contrast exact $O(2^d)$ Shapley enumeration, KernelSHAP weighted regression, and TreeSHAP $O(T L D^2)$ tree traversal.
- Distinguish interventional (marginal) vs. observational (conditional) background expectations and explain how each treats correlated proxies.
- Implement exact Shapley value computation and coalition weighting in pure Python and verify the Efficiency axiom.

> [!key]
> SHAP assigns each feature $j$ its average marginal contribution across all $2^d$ feature coalitions, guaranteeing $\phi_0 + \sum_{j=1}^d \phi_j = f(x)$—making local explanations mathematically consistent and globally aggregable.

<!-- play: ml-fairness-tradeoff-lab -->

---

## Why This Matters

SHAP has become the de facto standard for tabular explainability in regulated industries because it bridges individual adverse-action explanations and global model audits:

1. **Exact Accounting for Adverse Action:** Because $\phi_0 + \sum \phi_j = f(x)$, a bank can rank the top negative $\phi_j$ values as principal denial reasons and prove mathematically that no hidden residual was omitted.
2. **The Correlated Proxy Trap:** Suppose `zip_code` is $0.95$ correlated with `protected_group`, and a tree model only splits on `zip_code` (never `protected_group`). Under **observational** (conditional) SHAP, `protected_group` can still receive non-zero SHAP attribution because conditioning on `protected_group` shifts the expected value of `zip_code`. Under **interventional** SHAP, `protected_group` receives $\phi = 0$ (satisfying the Dummy axiom for $f$). Confusing the two leads to wrong compliance conclusions.
3. **Latency Budgets in Production:** Calling KernelSHAP with 2,000 coalition samples per request takes tens of milliseconds to seconds, whereas TreeSHAP computes exact attributions in sub-millisecond time for shallow GBDTs.

---

## 1. Architectural & Mathematical Foundations

### The Shapley Value Formula & Four Axioms

Treat the $d$ features $\{1, \dots, d\}$ as players in a cooperative game with value function $v_x(S)$ representing the model's expected output when only subset $S \subseteq \{1, \dots, d\}$ is known:
$$\phi_j(x) = \sum_{S \subseteq \{1, \dots, d\} \setminus \{j\}} \frac{|S|! \, (d - |S| - 1)!}{d!} \Big[ v_x(S \cup \{j\}) - v_x(S) \Big]$$

The combinatorial weight $\frac{|S|!(d - |S| - 1)!}{d!}$ is the probability that feature $j$ joins after coalition $S$ in a uniformly random permutation of all $d$ features.

SHAP is the **unique** solution satisfying:
1. **Efficiency:** $\sum_{j=1}^d \phi_j(x) = v_x(\{1,\dots,d\}) - v_x(\emptyset) = f(x) - \mathbb{E}[f(X)]$.
2. **Symmetry:** If $v_x(S \cup \{j\}) = v_x(S \cup \{k\})$ for all $S$, then $\phi_j = \phi_k$.
3. **Dummy:** If $v_x(S \cup \{j\}) = v_x(S)$ for all $S$, then $\phi_j = 0$.
4. **Additivity:** For $f = f_1 + f_2$, $\phi_j(f_1 + f_2) = \phi_j(f_1) + \phi_j(f_2)$ (critical for tree ensembles!).

```mermaid
flowchart LR
    Model["Trained Model f(x)"] --> Type{"Model Type & Budget?"}
    Type -->|"Small d <= 12"| Exact["Exact Shapley\nO(2^d) Coalitions"]
    Type -->|"Tree Ensemble (XGB/LGBM)"| Tree["TreeSHAP\nO(T * L * D^2) Exact"]
    Type -->|"Any Black-Box Model"| Kernel["KernelSHAP\nWeighted Linear Regression"]
```

> [!model]
> Think of **Shapley values** like splitting a restaurant bill fairly when friends arrive in random order: each person pays the average extra cost they add to whichever group is already seated at the table. Averaging over all $d!$ arrival orders guarantees everyone's shares sum to the exact total bill.

### Hand-Worked Numeric Example: 2-Feature Interaction Game

Suppose $f(x_1, x_2) = 10 + 4 x_1 + 2 x_2 + 6 x_1 x_2$ with binary features $x_1, x_2 \in \{0, 1\}$, and uniform background $\mathbb{P}(X_1=1)=\mathbb{P}(X_2=1)=0.5$ (independent).
Let's explain $x^* = (1, 1)$, where $f(1, 1) = 10 + 4 + 2 + 6 = 22$.

Compute the interventional coalition values $v(S) = \mathbb{E}_{X_{\bar{S}}}[f(x^*_S, X_{\bar{S}})]$:
- $v(\emptyset) = \mathbb{E}[f(X_1, X_2)] = 10 + 4(0.5) + 2(0.5) + 6(0.5)(0.5) = 10 + 2 + 1 + 1.5 = 14.5 = \phi_0$.
- $v(\{1\}) = \mathbb{E}[f(1, X_2)] = 10 + 4(1) + 2(0.5) + 6(1)(0.5) = 10 + 4 + 1 + 3 = 18.0$.
- $v(\{2\}) = \mathbb{E}[f(X_1, 1)] = 10 + 4(0.5) + 2(1) + 6(0.5)(1) = 10 + 2 + 2 + 3 = 17.0$.
- $v(\{1, 2\}) = f(1, 1) = 22.0$.

Now apply the $d=2$ Shapley formula (weights are $\frac{0!1!}{2!} = 0.5$ for $|S|=0$ and $\frac{1!0!}{2!} = 0.5$ for $|S|=1$):
- $\phi_1 = 0.5\big[v(\{1\}) - v(\emptyset)\big] + 0.5\big[v(\{1,2\}) - v(\{2\})\big] = 0.5(18.0 - 14.5) + 0.5(22.0 - 17.0) = 1.75 + 2.50 = 4.25$.
- $\phi_2 = 0.5\big[v(\{2\}) - v(\emptyset)\big] + 0.5\big[v(\{1,2\}) - v(\{1\})\big] = 0.5(17.0 - 14.5) + 0.5(22.0 - 18.0) = 1.25 + 2.00 = 3.25$.

Check **Efficiency**: $\phi_0 + \phi_1 + \phi_2 = 14.5 + 4.25 + 3.25 = 22.0 = f(1, 1)$. Exact!

### KernelSHAP vs. TreeSHAP

- **KernelSHAP** solves a weighted linear regression over sampled binary coalition masks $z' \in \{0, 1\}^d$ using the Shapley kernel weight:
  $$\pi_x(z') = \frac{d - 1}{\binom{d}{|z'|} \, |z'| \, (d - |z'|)}$$
  Notice $\pi_x(z')$ assigns highest weight to very small ($|z'|=1$) and very large ($|z'|=d-1$) coalitions, where individual marginal effects are sharpest.
- **TreeSHAP** tracks the proportion of all subsets flowing down both branches of each internal tree node simultaneously, reducing complexity from $O(2^d)$ to $O(T L D^2)$ (for $T$ trees, $L$ leaves, depth $D$).

> [!pitfall]
> **Interpreting SHAP on log-odds vs. probability scale.** TreeSHAP for binary classifiers defaults to **raw margin (log-odds)** space because Shapley additivity holds cleanly in log-odds. If you transform $\phi_j$ naively or compare log-odds SHAP to probability differences without passing a probability link, stakeholders will misread a $+1.5$ log-odds shift as $+150\%$ probability.

### Comparison Table: SHAP Variants

| Method | Exactness | Complexity | Model Agnostic? | Key Caveat |
| :--- | :--- | :--- | :--- | :--- |
| **Exact Shapley** | Exact | $O(2^d \cdot N_{\text{bg}})$ | Yes | Intractable for $d > 12$ |
| **KernelSHAP** | Monte Carlo approx. | $O(M \cdot N_{\text{bg}})$ | Yes | Needs large $M$ for stability; assumes feature independence unless conditioned |
| **TreeSHAP (Path-Dependent)** | Exact (observational) | $O(T L D^2)$ | Trees only | Can assign non-zero $\phi$ to unused correlated features |
| **TreeSHAP (Interventional)** | Exact (marginal) | $O(T L \cdot N_{\text{bg}})$ | Trees only | Evaluates off-manifold combinations if features are correlated |

---

## 2. Production Implementation & Try It Live

In production, always:
1. Verify **Efficiency** ($\left|\phi_0 + \sum_j \phi_j - f(x)\right| < 10^{-6}$).
2. Choose your **background dataset** deliberately (e.g., 100–500 stratified samples from the training distribution, or a specific reference cohort).
3. Document whether attributions are in **log-odds** or **probability** units.

### Try It Live (Browser Python)

This pure-Python implementation computes **exact interventional Shapley values** for any black-box function $f(x)$ over a background dataset, and verifies the **Efficiency** and **Dummy** axioms.

```python
import math
import itertools

def model(x):
    # x = [income, debt_ratio, unused_feature]
    x1, x2, _ = x
    return 10.0 + 4.0 * x1 + 2.0 * x2 + 6.0 * x1 * x2

# Background dataset representing 4 equally likely population profiles
background = [
    [0.0, 0.0, 1.0],
    [0.0, 1.0, 0.0],
    [1.0, 0.0, 1.0],
    [1.0, 1.0, 0.0],
]

def coalition_value(f, x_target, S, bg):
    # Interventional expectation: replace features NOT in S with background samples
    total = 0.0
    d = len(x_target)
    for b in bg:
        hybrid = [x_target[j] if j in S else b[j] for j in range(d)]
        total += f(hybrid)
    return total / len(bg)

def exact_shapley(f, x_target, bg):
    d = len(x_target)
    all_feats = set(range(d))
    phi_0 = coalition_value(f, x_target, set(), bg)
    phis = [0.0] * d

    for j in range(d):
        others = list(all_feats - {j})
        for r in range(len(others) + 1):
            weight = (math.factorial(r) * math.factorial(d - r - 1)) / math.factorial(d)
            for sub in itertools.combinations(others, r):
                S = set(sub)
                marginal = coalition_value(f, x_target, S | {j}, bg) - coalition_value(f, x_target, S, bg)
                phis[j] += weight * marginal
    return phi_0, phis

x_star = [1.0, 1.0, 5.0]
phi_0, phis = exact_shapley(model, x_star, background)
pred = model(x_star)

print(f"Baseline E[f(X)] (phi_0) = {phi_0:.4f}")
for j, val in enumerate(phis):
    print(f"phi_{j} = {val:+.4f}")
print(f"Sum (phi_0 + sum phi_j) = {phi_0 + sum(phis):.4f} vs f(x*) = {pred:.4f}")
assert abs((phi_0 + sum(phis)) - pred) < 1e-9
assert abs(phis[2]) < 1e-9  # Dummy axiom verified for unused_feature!
print("Efficiency & Dummy axioms: PASSED")
```

---

## 3. Common Pitfalls & Case Study

### Common Pitfalls

1. **Treating SHAP Summary Plots as Feature Importance Without Sign:** Mean $|\phi_j|$ ranks magnitude, not direction. Always inspect the beeswarm/dependence plot to see whether high values of $x_j$ push predictions up or down.
2. **Using Too Small a Background Sample in KernelSHAP:** Using a single zero vector or 5 samples biases $\phi_0$ and inflates variance. Use $N_{\text{bg}} \ge 100$ representative samples (or $k$-means weighted centroids).
3. **Confusing Local SHAP With Causation:** Even exact Shapley values measure how $f(x)$ responds to replacing features with background values—not real-world causal effects.

### Case Study: Sub-Millisecond Credit Adverse-Action Notices

A consumer lending platform needed real-time ECOA adverse-action reason codes for an XGBoost model ($d=45$ features, $T=300$ trees, max depth $6$) within a 25 ms p99 API SLA. Their initial prototype used KernelSHAP ($M=1,000$ samples), which took 420 ms per declined application and timed out under peak load. Switching to **TreeSHAP** (`interventional` with 50 k-means background centroids, computed in log-odds space and ranked by negative contribution $\phi_j < 0$) cut p99 explanation latency from 420 ms to **1.8 ms** while guaranteeing exact Efficiency ($\sum \phi_j = f(x) - \phi_0$).

---

> [!cheatsheet] SHAP Values — Master Cheat Sheet
> ### 1. Core Formula & Axioms
> - **Shapley Formula:** $\phi_j = \sum_{S \subseteq F \setminus \{j\}} \frac{|S|!(d-|S|-1)!}{d!} [v(S \cup \{j\}) - v(S)]$.
> - **4 Axioms:** Efficiency ($\phi_0 + \sum \phi_j = f(x)$), Symmetry, Dummy, Additivity.
>
> ### 2. Production SHAP Checklist
> - [ ] Use TreeSHAP ($O(T L D^2)$) for tree ensembles; reserve KernelSHAP for non-tree black boxes
> - [ ] Verify Efficiency ($\left|\phi_0 + \sum \phi_j - f(x)\right| < 10^{-6}$) in automated tests
> - [ ] Explicitly choose interventional vs. observational background expectations based on proxy-audit goals
> - [ ] Report attribution units clearly (log-odds vs. probability)

---

## Interview questions

> [!interview]
> **What are the four Shapley axioms, and why does Additivity matter for tree ensembles?**  
> The four axioms are Efficiency, Symmetry, Dummy, and Additivity. Additivity states that for $f = f_1 + f_2$, $\phi_j(f) = \phi_j(f_1) + \phi_j(f_2)$. Because a GBDT or Random Forest is a sum/average of $T$ individual trees, Additivity allows TreeSHAP to compute exact SHAP values for each tree independently in $O(L D^2)$ and sum them.

> [!interview]
> **How do interventional SHAP and observational (path-dependent) SHAP differ when a model never uses a protected attribute `A` directly, but uses a correlated proxy `Z`?**  
> Under interventional SHAP, breaking the correlation between `A` and `Z` means `A` has zero marginal effect on $f$, so $\phi_A = 0$ (Dummy axiom for $f$). Under observational/conditional SHAP, conditioning on `A` shifts the conditional distribution of `Z`, so `A` can receive non-zero attribution even though $f$ never reads `A`.

> [!interview]
> **Why does KernelSHAP use a specific kernel weight $\pi_x(z') = \frac{d-1}{\binom{d}{|z'|}|z'|(d-|z'|)}$ instead of uniform weights?**  
> Uniform weights over coalition sizes recover ordinary linear regression, not Shapley values. The Shapley kernel weight heavily upweights coalitions of size $1$ and $d-1$, mathematically matching the exact combinatorial Shapley solution when $M \to 2^d$.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question SHAP Values Quiz](/practice/quiz/ml-xai-shap-values/).

<details>
<summary><strong>1. What does the Efficiency axiom of Shapley values guarantee?</strong></summary>

The baseline expected prediction $\phi_0 = \mathbb{E}[f(X)]$ plus the sum of all feature attributions $\sum_{j=1}^d \phi_j(x)$ equals the exact model output $f(x)$.
</details>

<details>
<summary><strong>2. What is the Dummy axiom, and when can observational SHAP appear to violate it?</strong></summary>

The Dummy axiom states that a feature $j$ with zero marginal contribution to every coalition ($v(S \cup \{j\}) = v(S)$) must receive $\phi_j = 0$. Observational/conditional SHAP can assign non-zero attribution to an unused feature if it is correlated with features the model actually uses.
</details>

<details>
<summary><strong>3. Why is exact Shapley computation intractable for large d, and how does TreeSHAP solve this?</strong></summary>

Exact computation enumerates all $2^d$ feature coalitions. TreeSHAP exploits the hierarchical tree structure to track subset weights down tree paths simultaneously, running in polynomial $O(T L D^2)$ time.
</details>

<details>
<summary><strong>4. In KernelSHAP, why do coalitions of size 1 and d-1 receive the largest weights?</strong></summary>

Because the Shapley kernel $\frac{d-1}{\binom{d}{|z'|}|z'|(d-|z'|)}$ peaks at $|z'|=1$ and $|z'|=d-1$, where isolating a single feature's marginal contribution is most informative.
</details>

<details>
<summary><strong>5. True or False: Mean |phi_j| across a dataset tells you whether increasing feature j increases or decreases predictions.</strong></summary>

False. Mean $|\phi_j|$ only measures overall magnitude; you need signed beeswarm or dependence plots to see directionality.
</details>

<details>
<summary><strong>6. Why does TreeSHAP for binary classification typically output attributions in log-odds rather than probabilities?</strong></summary>

Because GBDT predictions are additive sums of tree leaves in log-odds (margin) space, where the Shapley Additivity axiom holds exactly across trees.
</details>

## Summary

- **Game-Theoretic Foundation:** SHAP is the unique additive attribution method satisfying Efficiency, Symmetry, Dummy, and Additivity.
- **Computational Scaling:** Exact Shapley is $O(2^d)$; TreeSHAP achieves exact polynomial-time $O(T L D^2)$ on tree ensembles; KernelSHAP approximates any black box via weighted linear regression.
- **Interventional vs. Observational:** Interventional SHAP audits what $f$ explicitly uses; observational SHAP reflects correlations with unused proxies.
- **Up Next:** [LIME and Counterfactual Explanations](../03-lime-and-counterfactual-explanations/README.md) explores local surrogate perturbations and actionable recourse.

---

Previous: [Global Explanations: Importance and Partial Dependence](../01-global-explanations-importance-and-partial-dependence/README.md) · Next: [LIME and Counterfactual Explanations](../03-lime-and-counterfactual-explanations/README.md) · Track overview: [Track: Explainability and Fairness](../README.md)
