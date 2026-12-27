# LIME and Counterfactual Explanations

<!-- hero: hld -->
**Track 13: Explainability & Fairness · Lesson 4 of 8** · Prerequisites: [SHAP Values](../02-shap-values/README.md)

> [!sixty]
> 1. **LIME fits a local sparse linear surrogate around $x^*$.** By sampling perturbations $z$ around $x^*$, weighting them with an exponential kernel $\pi_x(z)$, and fitting weighted Ridge/Lasso regression, LIME explains any black box locally.
> 2. **LIME's kernel width $\sigma$ and random sampling cause instability.** Two runs of LIME on the same instance can produce different top features if the perturbation count is too small or $\sigma$ is poorly tuned.
> 3. **Counterfactuals answer "what would change the outcome?"** Instead of attributing weights to current features, a counterfactual finds the closest valid input $x'$ such that $f(x') = y_{\text{target}}$.
> 4. **Proximity alone produces impossible recourse.** A counterfactual must also be **actionable** (never suggest changing `age` or `birth_country`), **sparse** (change 1–2 features), and **plausible** (stay on the data manifold).
> 5. **LIME/SHAP vs. Counterfactuals serve complementary goals.** Attributions explain *why* $f(x)$ fired; counterfactuals provide *how* a user can flip the decision.

## Roadmap

Telling a rejected mortgage applicant *"your `credit_utilization` had a LIME weight of $-0.38$"* explains the past, but does not tell them what they actually need to do to get approved next quarter. Conversely, suggesting *"decrease your age by 12 years"* is mathematically valid for an unconstrained optimizer, yet useless and offensive in production. LIME and counterfactual explanations tackle these two sides of local explainability: local surrogate attribution and actionable algorithmic recourse.

After this lecture you will be able to:
- Formulate LIME's weighted local surrogate objective and diagnose how kernel width $\sigma$ controls the bias-variance trade-off.
- Formulate counterfactual recourse optimization balancing target flip loss, $L_1$/$L_2$ distance, sparsity, and immutability constraints.
- Compare LIME, SHAP, and counterfactuals across stability, fidelity, and stakeholder utility.
- Implement both a pure-Python LIME explainer and a constrained counterfactual recourse solver on a nonlinear classifier.

> [!key]
> LIME approximates the local tangent of $f$ around $x^*$ via weighted perturbations, whereas counterfactuals search across the decision boundary $f(x') = y_{\text{target}}$ for the closest actionable, sparse, and realistic input $x'$.

<!-- play: ml-fairness-tradeoff-lab -->

---

## Why This Matters

In consumer-facing ML systems, local explanations are exposed directly to end users, customer support agents, and compliance auditors:

1. **The Instability Problem in LIME:** A fintech team deployed LIME to generate adverse-action explanations. Support agents noticed that refreshing the explanation page for the exact same applicant occasionally swapped the #1 and #2 denial reasons because LIME's random Gaussian perturbations were under-sampled ($N=200$) and the kernel width $\sigma$ was too narrow.
2. **Actionable Recourse vs. Nonsense Suggestions:** Under GDPR Article 22 and modern consumer-protection standards, algorithmic recourse must be feasible. A naive gradient-based counterfactual on a loan model might advise *"increase your `years_at_current_address` by 15 years and change `gender`"*—violating immutability and realism.
3. **Adversarial & Rashomon Multiplicity:** Multiple distinct counterfactuals can exist at similar distances from $x^*$ (e.g., pay off \$3,000 debt *or* increase income by \$8,000). Providing diverse counterfactuals (as in DiCE) lets users choose the most practical path.

---

## 1. Architectural & Mathematical Foundations

### LIME: Local Interpretable Model-Agnostic Explanations

Given a black-box model $f$, an instance $x \in \mathbb{R}^d$, a class of interpretable models $G$ (typically sparse linear models $g(z') = w^T z'$), and a complexity penalty $\Omega(g)$, LIME solves:
$$\xi(x) = \arg\min_{g \in G} \; \mathcal{L}(f, g, \pi_x) + \Omega(g)$$
where the weighted local squared loss is:
$$\mathcal{L}(f, g, \pi_x) = \sum_{z \in \mathcal{Z}} \pi_x(z) \, \Big(f(z) - g(z')\Big)^2, \qquad \pi_x(z) = \exp\!\left(-\frac{D(x, z)^2}{\sigma^2}\right)$$
- **Small $\sigma$:** Fits a tight neighborhood around $x$, increasing local fidelity to curved boundaries—but fewer neighbors get high weight, **increasing variance/instability**.
- **Large $\sigma$:** Smooths over a wide region, **reducing variance**—but degrades local fidelity if $f$ is nonlinear.

```mermaid
flowchart LR
    X["Instance x*"] --> Perturb["Sample Perturbations z ~ N(x*, s^2)"]
    Perturb --> Eval["Query Black-Box f(z)"]
    Eval --> Weight["Compute Kernel Weights pi_x(z)"]
    Weight --> Fit["Fit Weighted Ridge/Lasso g(z)"]
    X --> CF["Counterfactual Search\nmin d(x*, x') s.t. f(x') = y_target\n& x' actionable"]
```

> [!model]
> Think of **LIME** like placing a magnifying glass over $x^*$ and fitting a flat sheet of cardboard to the curved hill directly underneath the lens. Think of a **counterfactual** like standing on the "Denied" side of a river and finding the shortest legal footbridge across to the "Approved" bank without walking through private property (immutable features).

### Counterfactual Explanations (Wachter et al. + Actionability)

Given $x \in \mathbb{R}^d$ with undesired prediction $f(x) \ne y_{\text{target}}$, find $x'$ minimizing:
$$x^*_{\text{cf}} = \arg\min_{x' \in \mathcal{A}} \; \lambda \, \Big(f(x') - y_{\text{target}}\Big)^2 + d(x, x') + \gamma \, \|x' - x\|_0$$
where:
- $\mathcal{A} \subseteq \mathbb{R}^d$ is the **actionable, plausible feasible set** (e.g., `age` fixed, `income >= current_income`, integer features remain integers, features stay within observed quantile bounds).
- $d(x, x') = \sum_{j=1}^d \frac{|x_j - x'_j|}{\text{MAD}_j}$ is the **MAD-normalized $L_1$ distance** (scale-invariant across features like income in dollars vs. utilization in $[0, 1]$, and naturally encourages sparsity).

### Hand-Worked Numeric Example: MAD-Normalized Counterfactual

Suppose an applicant has `income = 40` (\$k) and `debt_ratio = 0.60`, with Median Absolute Deviations $\text{MAD}_{\text{inc}} = 20$ and $\text{MAD}_{\text{debt}} = 0.15$.
The approval rule is $f(\text{inc}, \text{debt}) = \mathbb{I}(0.02 \cdot \text{inc} - 1.5 \cdot \text{debt} \ge 0)$.
Currently: $0.02(40) - 1.5(0.60) = 0.80 - 0.90 = -0.10 < 0$ (Denied).
Compare two candidate counterfactuals that both reach $0.0$:
1. **Change only `income`:** Need $0.02 \cdot \text{inc}' - 0.90 = 0 \implies \text{inc}' = 45$ (\$5k raise).
   - MAD-normalized cost: $\frac{|45 - 40|}{20} = 0.25$.
2. **Change only `debt_ratio`:** Need $0.80 - 1.5 \cdot \text{debt}' = 0 \implies \text{debt}' = 0.5333$ ($-0.0667$ reduction).
   - MAD-normalized cost: $\frac{|0.5333 - 0.60|}{0.15} = 0.444$.

Option 1 (`income = 45`) has lower MAD-normalized cost ($0.25 < 0.444$) and changes only 1 feature.

> [!pitfall]
> **Ignoring feature scale and immutability in counterfactuals.** Using unnormalized Euclidean distance $\|x - x'\|_2$ makes a \$1,000 income change look 1,000x larger than a $1.0$ debt-ratio change, biasing all recourse toward tiny-scale features. Always normalize by MAD or standard deviation and lock immutable columns.

### Comparison Table: LIME vs. SHAP vs. Counterfactuals

| Dimension | LIME | SHAP | Counterfactuals |
| :--- | :--- | :--- | :--- |
| **Core Question** | "What local linear weights explain $f$ near $x^*$?" | "How much did each feature shift $f(x^*)$ from $\mathbb{E}[f(X)]$?" | "What minimal actionable change flips $f(x^*)$?" |
| **Output** | Local feature weights $w \in \mathbb{R}^d$ | Additive attributions $\phi \in \mathbb{R}^d$ | Concrete modified input $x' \in \mathbb{R}^d$ |
| **Additivity Guarantee** | No | Yes (Efficiency: $\phi_0 + \sum \phi_j = f(x^*)$) | N/A |
| **Stability** | Sensitive to $\sigma$ and random seed | Exact for TreeSHAP; stable with large $M$ | Multiple valid solutions (Rashomon set) |
| **Best Stakeholder Fit** | Quick model-agnostic local sanity checks | Regulated adverse-action accounting & audits | End-user actionable recourse |

---

## 2. Production Implementation & Try It Live

In production:
- For **LIME**, fix random seeds or use deterministic quasi-Monte Carlo sampling, use enough perturbations ($N \ge 1,000$), and log local $R^2$ fidelity alongside the explanation.
- For **Counterfactuals**, enforce domain constraints (`immutable` features, directional monotonicity like `age` only increasing, min/max bounds) and verify $f(x_{\text{cf}})$ actually crosses the decision threshold.

### Try It Live (Browser Python)

This pure-Python script implements both:
1. **LIME** (Gaussian perturbations + exponential kernel + weighted Ridge regression solved via Gaussian elimination).
2. **Constrained Counterfactual Search** (projected coordinate/random search with MAD normalization and immutable feature locking).

```python
import math
import random

random.seed(123)

def predict_prob(x):
    # Nonlinear credit approval probability; features: [income_k, debt_ratio, age]
    inc, debt, age = x
    logit = 0.06 * inc - 4.5 * debt + 0.01 * age - 0.5
    return 1.0 / (1.0 + math.exp(-logit))

def solve_linear_system(A, b):
    # Gaussian elimination with partial pivoting for small d x d systems
    n = len(b)
    M = [row[:] + [b[i]] for i, row in enumerate(A)]
    for col in range(n):
        piv = max(range(col, n), key=lambda r: abs(M[r][col]))
        M[col], M[piv] = M[piv], M[col]
        for r in range(col + 1, n):
            factor = M[r][col] / M[col][col]
            for c in range(col, n + 1):
                M[r][c] -= factor * M[col][c]
    w = [0.0] * n
    for r in range(n - 1, -1, -1):
        w[r] = (M[r][n] - sum(M[r][c] * w[c] for c in range(r + 1, n))) / M[r][r]
    return w

def lime_explain(f, x0, scales, sigma=1.0, n_samples=800, l2=1e-3):
    d = len(x0)
    # Design matrix with intercept: [1, (z_0 - x0_0)/s_0, ...]
    XtWX = [[0.0] * (d + 1) for _ in range(d + 1)]
    XtWy = [0.0] * (d + 1)
    for _ in range(n_samples):
        delta_std = [random.gauss(0.0, 0.7) for _ in range(d)]
        z = [x0[j] + delta_std[j] * scales[j] for j in range(d)]
        dist2 = sum(delta_std[j] ** 2 for j in range(d))
        w = math.exp(-dist2 / (sigma ** 2))
        y = f(z)
        feat = [1.0] + delta_std
        for i in range(d + 1):
            XtWy[i] += w * feat[i] * y
            for k in range(d + 1):
                XtWX[i][k] += w * feat[i] * feat[k]
    for i in range(1, d + 1):
        XtWX[i][i] += l2
    coeffs = solve_linear_system(XtWX, XtWy)
    return coeffs[0], coeffs[1:]

def find_counterfactual(f, x0, mads, immutable_idx, target_prob=0.55):
    best_cf = None
    best_cost = float("inf")
    for _ in range(3000):
        cand = list(x0)
        # Perturb only mutable features (income_k in [20, 150], debt_ratio in [0.05, 0.90])
        if 0 not in immutable_idx:
            cand[0] = max(20.0, min(150.0, x0[0] + random.uniform(-10.0, 40.0)))
        if 1 not in immutable_idx:
            cand[1] = max(0.05, min(0.90, x0[1] + random.uniform(-0.35, 0.05)))
        if f(cand) >= target_prob:
            cost = sum(abs(cand[j] - x0[j]) / mads[j] for j in range(len(x0)))
            if cost < best_cost:
                best_cost = cost
                best_cf = cand
    return best_cf, best_cost

x_applicant = [42.0, 0.58, 34.0]
scales = [15.0, 0.15, 10.0]
print(f"Applicant {x_applicant} -> P(approve) = {predict_prob(x_applicant):.4f}")

intercept, weights = lime_explain(predict_prob, x_applicant, scales)
print(f"LIME intercept={intercept:.4f}, standardized weights={[round(w, 4) for w in weights]}")

cf, cost = find_counterfactual(predict_prob, x_applicant, scales, immutable_idx={2})
print(f"Best Counterfactual (age locked): {[round(v, 3) for v in cf]}, P(approve)={predict_prob(cf):.4f}, MAD-cost={cost:.3f}")
```

---

## 3. Common Pitfalls & Case Study

### Common Pitfalls

1. **Discretizing Continuous Features Badly in LIME:** Default tabular LIME discretizes continuous features into quartiles; if $x^*$ sits near a quartile boundary, tiny noise flips the bin and changes the explanation completely.
2. **Off-Manifold Counterfactuals:** A counterfactual might flip $f(x')$ by entering an impossible region (e.g., `credit_score = 850` with `bankruptcies = 4`). Adding a density/nearest-neighbor penalty keeps $x'$ realistic.
3. **Exposing Sensitive Model Secrets via Unlimited Counterfactual Queries:** Returning exact counterfactuals to arbitrary API callers can allow attackers to reconstruct the decision boundary (model extraction). Rate-limit and coarsen recourse responses in public APIs.

### Case Study: Stabilizing Adverse-Action Recourse in Consumer Banking

A digital lender replaced an unstable LIME deployment ($N=300$, unnormalized $\sigma=0.25$) that gave inconsistent explanations on 18% of repeat queries with a two-part system: TreeSHAP for deterministic regulatory reason codes, paired with a MAD-normalized counterfactual generator enforcing domain constraints (`age` and `marital_status` immutable; `debt` only allowed to decrease; `income` capped at $+30\%$). Support escalations over contradictory denial letters dropped by 84%, and 22% of declined applicants who received concrete recourse goals re-applied successfully within 6 months.

---

> [!cheatsheet] LIME & Counterfactuals — Master Cheat Sheet
> ### 1. Formulas
> - **LIME:** $\min_{g \in G} \sum_z \exp(-D(x,z)^2 / \sigma^2)(f(z) - g(z'))^2 + \Omega(g)$.
> - **Counterfactuals:** $\min_{x' \in \mathcal{A}} \lambda(f(x') - y_{\text{target}})^2 + \sum_j \frac{|x_j - x'_j|}{\text{MAD}_j} + \gamma \|x' - x\|_0$.
>
> ### 2. Production Checklist
> - [ ] Fix random seeds / increase perturbation count ($N \ge 1,000$) and log local $R^2$ fidelity for LIME
> - [ ] Normalize counterfactual distances by MAD or std so feature scales do not distort recourse
> - [ ] Lock immutable features (`age`, `race`, `birth_country`) and enforce directional/range bounds
> - [ ] Prefer diverse, sparse counterfactuals (changing 1–3 features) over dense, unrealistic vectors

---

## Interview questions

> [!interview]
> **How does the kernel width $\sigma$ in LIME affect the bias-variance trade-off of the local explanation?**  
> A very small $\sigma$ restricts high weights to a tiny neighborhood around $x^*$, giving low bias (high fidelity to local curvature) but high variance/instability because few samples contribute. A large $\sigma$ smooths over more samples (low variance), but introduces bias if $f$ is nonlinear across the wider region.

> [!interview]
> **Why is $L_1$ distance normalized by Median Absolute Deviation (MAD) preferred over raw Euclidean ($L_2$) distance for tabular counterfactuals?**  
> Raw $L_2$ distance is dominated by large-scale features (e.g., income in dollars vs. debt ratio in $[0,1]$). Dividing each coordinate's absolute difference by its MAD makes costs scale-invariant across features and naturally promotes sparse changes (altering only 1–2 features).

> [!interview]
> **Compare SHAP and counterfactual explanations: when is each the right tool?**  
> SHAP answers *"why did the model output this score?"* by decomposing $f(x) - \mathbb{E}[f(X)]$ across features—ideal for model auditing and regulatory reason codes. Counterfactuals answer *"what minimal actionable change flips the decision?"*—ideal for end-user algorithmic recourse.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question LIME & Counterfactuals Quiz](/practice/quiz/ml-xai-lime-and-counterfactuals/).

<details>
<summary><strong>1. What type of surrogate model does LIME fit around an instance x*?</strong></summary>

A locally weighted, sparse interpretable model (typically weighted Ridge or Lasso linear regression) trained on perturbed samples around $x^*$.
</details>

<details>
<summary><strong>2. Why can running LIME twice on the same instance produce different top features?</strong></summary>

Because LIME relies on random perturbation sampling; if the sample budget $N$ is small or kernel width $\sigma$ is too narrow, Monte Carlo variance causes unstable regression weights.
</details>

<details>
<summary><strong>3. What are the four key properties of a high-quality counterfactual explanation?</strong></summary>

Validity ($f(x') = y_{\text{target}}$), proximity (minimal distance to $x$), sparsity (few features changed), and actionability/plausibility (respecting immutable attributes and staying on the data manifold).
</details>

<details>
<summary><strong>4. Why must immutable features like `birth_country` or `age` (decreasing) be constrained in counterfactual search?</strong></summary>

Without constraints, an optimizer may suggest physically or legally impossible changes, rendering the recourse useless to the user.
</details>

<details>
<summary><strong>5. True or False: LIME weights are guaranteed to sum to f(x*) - E[f(X)] just like SHAP values.</strong></summary>

False. Only Shapley values satisfy the Efficiency axiom; LIME fits a local regression whose intercept and weights approximate $f$ locally without global baseline additivity.
</details>

<details>
<summary><strong>6. What is the "Rashomon effect" in counterfactual explanations?</strong></summary>

Multiple distinct counterfactuals can achieve the target outcome at roughly the same minimal cost (e.g., increasing income vs. paying down debt), which motivates returning a diverse set of options.
</details>

## Summary

- **LIME:** Explains any black box locally via kernel-weighted sparse linear surrogates, trading off local fidelity against perturbation variance via $\sigma$.
- **Counterfactuals:** Find the nearest valid, sparse, actionable, and plausible input $x'$ that flips the model's prediction.
- **MAD Normalization & Constraints:** Scale-invariant $L_1$/MAD distance and immutability locks are mandatory for realistic recourse.
- **Up Next:** [Fairness: Definitions and Trade-Offs](../04-fairness-definitions-and-trade-offs/README.md) formalizes group fairness metrics and proves why they cannot all be satisfied simultaneously.

---

Previous: [SHAP Values](../02-shap-values/README.md) · Next: [Fairness: Definitions and Trade-Offs](../04-fairness-definitions-and-trade-offs/README.md) · Track overview: [Track: Explainability and Fairness](../README.md)
