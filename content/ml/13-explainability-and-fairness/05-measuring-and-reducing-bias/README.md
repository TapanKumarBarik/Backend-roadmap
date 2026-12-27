# Measuring and Reducing Bias

<!-- hero: hld -->
**Track 13: Explainability & Fairness · Lesson 6 of 8** · Prerequisites: [Fairness: Definitions and Trade-Offs](../04-fairness-definitions-and-trade-offs/README.md)

> [!sixty]
> 1. **Bias enters at every stage—data, labels, features, and thresholds.** Measurement bias, historical label bias, representation skew, and proxy encoding require different remedies than model-level tuning alone.
> 2. **Slice metrics with confidence intervals.** Always evaluate subgroup TPR, FPR, PPV, and calibration with bootstrap or Wilson confidence intervals; small slices can show noisy false alarms.
> 3. **Three mitigation families: Pre-, In-, and Post-processing.** Pre-processing reweights/resamples data; in-processing adds fairness constraints or adversarial debiasing to the loss; post-processing adjusts group-specific decision thresholds.
> 4. **Post-processing (Hardt et al.) is the fastest, safest lever—with a legal caveat.** Threshold tuning requires zero retraining and preserves score calibration, but using explicit group thresholds at inference can raise disparate-treatment legal questions in some jurisdictions.
> 5. **Verify the Pareto frontier, never just one metric.** Every debiasing intervention trades off accuracy/utility against fairness; you must check that fixing one slice did not degrade calibration or harm a third group.

## Roadmap

Suppose your fairness audit flags that a loan-default model has a $16\%$ True Positive Rate gap between two geographic cohorts. Jumping straight to "reweight the training data" or "tune group thresholds" without diagnosing *why* the gap exists—whether from representation skew, noisy labels, or threshold misalignment—often destroys calibration or worsens outcomes for another subgroup.

After this lecture you will be able to:
- Slice evaluation metrics by group and intersectional cohorts with uncertainty bounds (bootstrap / Wilson intervals).
- Compare pre-processing (reweighting), in-processing (constrained optimization / adversarial debiasing), and post-processing (threshold optimization) across accuracy, implementation cost, and legal constraints.
- Construct and inspect a fairness-accuracy Pareto frontier to select an operating point.
- Implement inverse-propensity reweighting and Hardt-style group threshold optimization in pure Python.

> [!key]
> Bias mitigation is a **constrained multi-objective optimization** problem: measure subgroup metrics with confidence intervals first, choose the intervention stage matched to the root cause, and validate the full Pareto frontier on held-out data.

<!-- play: ml-fairness-tradeoff-lab -->

---

## Why This Matters

In production ML, naive bias fixes routinely backfire:

1. **The "Fairness-Gerrymandering" Regression:** A healthcare triage team applied a global reweighting scheme to equalize selection rates between urban and rural patients. Selection rates equalized, but overall AUC dropped by $0.06$ and **False Negative Rates for elderly patients spiked** because the team never checked intersectional slices after mitigation.
2. **Label Bias vs. Model Bias:** If historical arrest records (rather than true crime) or historical manager ratings (rather than objective output) are used as $Y$, an unconstrained model faithfully reproduces historical bias. Post-processing thresholds cannot fix corrupted labels $Y$—only better target definitions or pre-processing/label audits can.
3. **Production Deployment Reality:** Retraining a 50-feature production model with an in-processing adversarial loss can take weeks of MLOps validation, whereas post-processing threshold optimization can be A/B tested behind a feature flag in days—*if* legal counsel approves group-aware thresholds.

---

## 1. Architectural & Mathematical Foundations

### The Three Mitigation Stages

```mermaid
flowchart LR
    Data["Raw Data (X, A, Y)"] --> Pre["1. Pre-Processing\nReweighting / Resampling\n(Kamiran & Calders)"]
    Pre --> Train["2. In-Processing\nConstrained Loss / Exponentiated Gradient\nL(theta) + lambda * Gap(theta)"]
    Train --> Post["3. Post-Processing\nGroup Thresholds (t_0, t_1)\n(Hardt et al.)"]
    Post --> Audit["4. Pareto & Regression Audit\nAUC, ECE, Intersectional Slices"]
```

> [!model]
> Think of **pre-processing** as rebalancing the ingredients before baking, **in-processing** as adjusting the oven temperature and recipe during baking, and **post-processing** as slicing the finished cake differently to serve fair portions.

### Mathematical Formulations

1. **Pre-Processing: Kamiran & Calders Reweighting:**
   Assign each sample $(x_i, a_i, y_i)$ a weight $w_i$ equal to the ratio of expected independent frequency to observed joint frequency:
   $$w(a, y) = \frac{P(A = a) \cdot P(Y = y)}{P(A = a, Y = y)}$$
   If group $a$ is underrepresented among positive labels ($P(A=a, Y=1) < P(A=a)P(Y=1)$), $w(a, 1) > 1$ upweights those samples during training.

2. **In-Processing: Lagrangian / Penalized Objective:**
   Minimize task loss plus a differentiable fairness penalty (e.g., covariance or smooth TPR gap):
   $$\min_\theta \; \frac{1}{n}\sum_{i=1}^n \ell\big(f_\theta(x_i), y_i\big) + \lambda \cdot \left|\text{TPR}_0(\theta) - \text{TPR}_1(\theta)\right|$$
   Sweeping $\lambda \ge 0$ traces the **accuracy–fairness Pareto frontier**.

3. **Post-Processing: Group Threshold Optimization (Hardt et al.):**
   Keep the calibrated score $S = f(x) \in [0, 1]$ unchanged, and choose group-specific thresholds $(t_0, t_1)$ (or randomized thresholds for exact equality) to solve:
   $$\max_{t_0, t_1} \; \text{Utility}(t_0, t_1) \quad \text{s.t.} \quad \left|\text{TPR}_0(t_0) - \text{TPR}_1(t_1)\right| \le \epsilon$$

### Hand-Worked Numeric Example: Reweighting Weights

Suppose $N = 1,000$ samples with:
- $P(A=0) = 0.70$, $P(A=1) = 0.30$
- $P(Y=1) = 0.40$, $P(Y=0) = 0.60$
- Observed $(A=1, Y=1)$ count is $60$, so $P(A=1, Y=1) = 0.06$.

Under independence, we would expect $P(A=1)P(Y=1) = 0.30 \times 0.40 = 0.12$.
The Kamiran & Calders sample weight for $(A=1, Y=1)$ is:
$$w(1, 1) = \frac{0.12}{0.06} = 2.0$$
Meanwhile, $(A=1, Y=0)$ has $P(A=1, Y=0) = 0.30 - 0.06 = 0.24$, vs. expected $0.30 \times 0.60 = 0.18$, so:
$$w(1, 0) = \frac{0.18}{0.24} = 0.75$$
Every positive sample in the disadvantaged group gets $2\times$ weight, while negative samples get $0.75\times$ weight, removing statistical correlation between $A$ and $Y$ in the weighted training distribution.

> [!pitfall]
> **Using group-specific thresholds without checking legal disparate-treatment rules.** While post-processing is mathematically optimal for Equal Opportunity, some regulated domains (like US fair lending under ECOA) restrict using protected attributes $A$ directly in the scoring/thresholding function at inference time. Always verify legal permissibility before deploying $t_a$.

### Comparison Table: Pre- vs. In- vs. Post-Processing

| Stage | Examples | Retraining Needed? | Uses $A$ at Inference? | Main Strength | Main Risk |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Pre-Processing** | Reweighting, SMOTE, Fair Representations | Yes | **No** | Model-agnostic; fixes representation skew | May not stop proxy learning in deep/tree models |
| **In-Processing** | Exponentiated Gradient, Adversarial Debiasing | Yes | **No** | Directly optimizes accuracy–fairness Pareto frontier | Harder to tune; can destabilize training |
| **Post-Processing** | Hardt Thresholds, Reject Option Classification | **No** | **Yes** (if $t_a$ varies) | Fast to deploy; preserves score calibration | Disparate-treatment legal constraints; suboptimal if score ranking differs |

---

## 2. Production Implementation & Try It Live

In production, always sweep the mitigation hyperparameter (e.g., $\lambda$ or target $\epsilon$) on a **validation split** and evaluate the chosen operating point on an untouched **test split** with bootstrap confidence intervals.

### Try It Live (Browser Python)

This pure-Python script demonstrates:
1. Computing **Kamiran & Calders sample weights** $w(a, y)$.
2. Sweeping **post-processing group thresholds** $(t_0, t_1)$ on calibrated scores to achieve **Equal Opportunity** ($\text{TPR}_0 \approx \text{TPR}_1$) while tracking overall accuracy on the Pareto frontier.

```python
import random

random.seed(42)

# Synthetic calibrated scores S, sensitive group A in {0, 1}, true label Y in {0, 1}
# Group 1 has lower average score distribution -> lower TPR at a single threshold 0.50
data = []
for _ in range(400):
    a = 0 if random.random() < 0.6 else 1
    p_y = 0.45 if a == 0 else 0.30
    y = 1 if random.random() < p_y else 0
    # Score correlated with y, slightly shifted down for group 1
    mean_s = (0.68 if y == 1 else 0.32) - (0.10 if a == 1 else 0.0)
    s = max(0.01, min(0.99, random.gauss(mean_s, 0.16)))
    data.append((a, y, s))

# 1. Compute Kamiran & Calders pre-processing weights
n = len(data)
for a_val in (0, 1):
    for y_val in (0, 1):
        p_a = sum(1 for a, _, _ in data if a == a_val) / n
        p_y = sum(1 for _, y, _ in data if y == y_val) / n
        p_ay = sum(1 for a, y, _ in data if a == a_val and y == y_val) / n
        w = (p_a * p_y) / p_ay
        print(f"Pre-processing weight w(A={a_val}, Y={y_val}) = {w:.3f}")

def eval_thresholds(rows, t0, t1):
    correct = 0
    tprs = {}
    fprs = {}
    for g, t in ((0, t0), (1, t1)):
        sub = [(y, 1 if s >= t else 0) for a, y, s in rows if a == g]
        tp = sum(1 for y, yp in sub if y == 1 and yp == 1)
        fn = sum(1 for y, yp in sub if y == 1 and yp == 0)
        fp = sum(1 for y, yp in sub if y == 0 and yp == 1)
        tn = sum(1 for y, yp in sub if y == 0 and yp == 0)
        correct += tp + tn
        tprs[g] = tp / (tp + fn)
        fprs[g] = fp / (fp + tn)
    acc = correct / len(rows)
    return acc, tprs[0], tprs[1], fprs[0], fprs[1]

# 2. Baseline single threshold t=0.50
acc, tpr0, tpr1, fpr0, fpr1 = eval_thresholds(data, 0.50, 0.50)
print(f"\nBaseline (t0=0.50, t1=0.50): Acc={acc:.3f}, TPR0={tpr0:.3f}, TPR1={tpr1:.3f}, TPR_gap={abs(tpr0-tpr1):.3f}")

# 3. Post-processing search for Equal Opportunity (|TPR0 - TPR1| <= 0.02) maximizing accuracy
best = None
for i in range(20, 81, 2):
    for j in range(20, 81, 2):
        t0, t1 = i / 100.0, j / 100.0
        a_val, tr0, tr1, fr0, fr1 = eval_thresholds(data, t0, t1)
        if abs(tr0 - tr1) <= 0.02:
            if best is None or a_val > best[0]:
                best = (a_val, t0, t1, tr0, tr1, fr0, fr1)

acc_b, t0_b, t1_b, tr0_b, tr1_b, fr0_b, fr1_b = best
print(f"Post-processed (t0={t0_b:.2f}, t1={t1_b:.2f}): Acc={acc_b:.3f}, TPR0={tr0_b:.3f}, TPR1={tr1_b:.3f}, TPR_gap={abs(tr0_b-tr1_b):.3f}")
```

---

## 3. Common Pitfalls & Case Study

### Common Pitfalls

1. **Overfitting Thresholds on Small Validation Slices:** Tuning $(t_0, t_1)$ on a validation set with only 30 positive samples in Group 1 causes high variance; always verify on a separate test split with bootstrap confidence intervals.
2. **Ignoring Score Calibration After In-Processing:** Adding a strong fairness penalty $\lambda$ can distort predicted probabilities so they are no longer calibrated, breaking downstream expected-value decisions.
3. **Fixing the Symptom Instead of Label Bias:** If historical labels $Y$ systematically undercount qualified candidates in Group 1, forcing $\text{TPR}_0 = \text{TPR}_1$ against biased labels still misallocates opportunity.

### Case Study: Mitigating Geographic Bias Without Breaking Calibration

A B2B credit platform discovered a 14% TPR gap between Tier-1 metro businesses and rural businesses. Because their underwriting policy prohibited using geographic group at inference time (disparate-treatment rule), post-processing thresholds were ruled out. Instead, the team applied **Kamiran & Calders reweighting** during GBDT training, added richer cash-flow features from open-banking APIs (reducing reliance on ZIP-code proxies), and re-calibrated scores via isotonic regression. The TPR gap fell from 14% to 2.8% with only a 0.004 drop in overall ROC-AUC.

---

> [!cheatsheet] Measuring & Reducing Bias — Master Cheat Sheet
> ### 1. Mitigation Toolkit
> - **Pre-Processing:** $w(a, y) = \frac{P(A=a)P(Y=y)}{P(A=a, Y=y)}$ (no $A$ at inference; model-agnostic).
> - **In-Processing:** $\min_\theta \mathcal{L}(\theta) + \lambda \cdot \text{FairnessGap}(\theta)$ (traces Pareto frontier).
> - **Post-Processing:** Tune $(t_0, t_1)$ on calibrated scores (fastest; check legal rules on $A$ at inference).
>
> ### 2. Debiasing Verification Checklist
> - [ ] Measure subgroup metrics with confidence intervals before choosing a fix
> - [ ] Audit labels $Y$ for historical measurement bias before modeling
> - [ ] Plot the accuracy–fairness Pareto frontier on validation data
> - [ ] Re-check calibration (ECE) and intersectional slices on an untouched test split after mitigation

---

## Interview questions

> [!interview]
> **Compare pre-processing, in-processing, and post-processing bias mitigation across deployment speed, accuracy, and legal constraints.**  
> Post-processing (threshold tuning) requires no retraining and is fastest to deploy, but uses protected group $A$ at inference time, which can violate disparate-treatment rules in domains like lending. Pre-processing (reweighting) and in-processing (constrained optimization) do not require $A$ at inference, with in-processing generally achieving a better accuracy–fairness Pareto frontier at the cost of retraining complexity.

> [!interview]
> **How does Kamiran & Calders sample reweighting work mathematically?**  
> It assigns each training example $(x_i, a_i, y_i)$ weight $w(a_i, y_i) = \frac{P(A=a_i)P(Y=y_i)}{P(A=a_i, Y=y_i)}$. This upweights underrepresented $(A, Y)$ combinations and downweights overrepresented ones so $A$ and $Y$ become statistically independent in the weighted training distribution.

> [!interview]
> **Why should you always check intersectional slices and calibration *after* applying a bias-mitigation technique?**  
> Optimizing a single fairness metric (like Demographic Parity on gender) can degrade calibration, reduce accuracy sharply, or worsen error rates for an intersectional subgroup (fairness gerrymandering). Checking the full Pareto frontier and intersectional slices on a held-out test set catches regressions before launch.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Measuring & Reducing Bias Quiz](/practice/quiz/ml-xai-measuring-reducing-bias/).

<details>
<summary><strong>1. Which bias mitigation stage requires zero model retraining?</strong></summary>

Post-processing (e.g., tuning group-specific decision thresholds $t_0, t_1$ on calibrated model scores).
</details>

<details>
<summary><strong>2. What does Kamiran & Calders reweighting compute for sample (a, y)?</strong></summary>

The ratio $w(a, y) = \frac{P(A=a)P(Y=y)}{P(A=a, Y=y)}$, which makes $A$ and $Y$ independent under the weighted empirical distribution.
</details>

<details>
<summary><strong>3. Why might post-processing group thresholds (t_0, t_1) be legally restricted in fair lending?</strong></summary>

Because applying different decision thresholds based on a protected attribute at inference time can constitute unlawful disparate treatment under laws like ECOA.
</details>

<details>
<summary><strong>4. What is the purpose of sweeping lambda in an in-processing penalized loss L(theta) + lambda * Gap(theta)?</strong></summary>

To trace the accuracy–fairness Pareto frontier so stakeholders can pick the operating point with the best trade-off.
</details>

<details>
<summary><strong>5. True or False: If a subgroup has only 15 positive samples in the validation set, a point estimate of TPR without confidence intervals is reliable enough to ship threshold changes.</strong></summary>

False. Small subgroup sample sizes produce wide confidence intervals; tuning thresholds on 15 samples severely overfits noise.
</details>

<details>
<summary><strong>6. What is "fairness gerrymandering" during bias mitigation?</strong></summary>

Improving a fairness metric on coarse marginal groups (e.g., all women vs. all men) while masking or worsening disparities on finer intersectional subgroups.
</details>

## Summary

- **Measure First:** Slice metrics across groups and intersections with confidence intervals, and audit labels for historical bias.
- **Three Mitigation Levers:** Pre-processing (reweighting), in-processing (constrained optimization), and post-processing (group thresholds).
- **Legal & Calibration Guardrails:** Check whether $A$ is permitted at inference, and verify calibration and intersectional slices after every fix.
- **Up Next:** [Model Cards and Documentation](../06-model-cards-and-documentation/README.md) establishes standardized governance artifacts to record these evaluations.

---

Previous: [Fairness: Definitions and Trade-Offs](../04-fairness-definitions-and-trade-offs/README.md) · Next: [Model Cards and Documentation](../06-model-cards-and-documentation/README.md) · Track overview: [Track: Explainability and Fairness](../README.md)
