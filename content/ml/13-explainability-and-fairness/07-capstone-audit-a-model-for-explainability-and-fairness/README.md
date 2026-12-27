# Capstone: Audit a Model for Explainability and Fairness

<!-- hero: hld -->
**Track 13: Explainability & Fairness · Lesson 8 of 8** · Prerequisites: [Model Cards and Documentation](../06-model-cards-and-documentation/README.md)

> [!sixty]
> 1. **An end-to-end XAI & Fairness audit is a structured pipeline, not an ad-hoc notebook.** It connects global feature/proxy inspection, local counterfactual/SHAP checks, disaggregated group metrics, bias mitigation, and a gated Model Card.
> 2. **Global explanations catch proxy leakage before fairness tuning.** Running PFI or SHAP globally reveals when a model leans on a correlated proxy (e.g., `zip_risk` encoding `group`) rather than legitimate risk signals.
> 3. **Local explanations verify individual consistency and recourse.** Auditing rejected cases with SHAP/LIME and constrained counterfactuals ensures adverse-action reasons are faithful and actionable.
> 4. **Mitigation must be validated on an untouched test split.** Measure the baseline vs. mitigated Pareto frontier (AUC, ECE, TPR gap, FPR gap, Disparate Impact) before signing off.
> 5. **The audit concludes with a Go / Conditional-Go / No-Go Model Card.** Every finding, trade-off, and monitoring trigger is recorded as a versioned release artifact.

## Roadmap

Everything in Track 13—global explanations (PFI, PDP/ICE, ALE), local attributions (SHAP, LIME), counterfactual recourse, fairness impossibility trade-offs, bias mitigation, and Model Cards—comes together in a real-world pre-launch audit. In this capstone, you will audit a credit-scoring model end-to-end: uncovering a hidden proxy bias, quantifying group disparities, applying a targeted mitigation, and emitting a machine-verifiable Model Card verdict.

After this lecture you will be able to:
- Execute a complete 5-stage Explainability & Fairness audit on a tabular classifier.
- Connect global/local explainability findings (proxy reliance) to disaggregated fairness disparities.
- Evaluate baseline vs. mitigated models on an untouched test split across utility, calibration, and fairness.
- Produce a structured Model Card and Go/No-Go audit report ready for engineering and compliance sign-off.

> [!key]
> A production ML audit links **why** the model predicts (global + local explainability) to **who** it harms (disaggregated fairness + calibration) and **whether** it is safe to ship (mitigated Pareto check + gated Model Card).

<!-- play: ml-fairness-tradeoff-lab -->

---

## Why This Matters

In real-world ML engineering, explainability and fairness are rarely separate teams' problems—they are two halves of the same pre-launch audit:

1. **The Audit Failure Pattern:** A model passes overall AUC (`0.85`), passes "unawareness" (no `group` column in $X$), and ships. Three months later, compliance finds a $22\%$ TPR gap between cohorts. Why? Because `neighborhood_score` was a $0.90$ proxy for `group`, and nobody ran a joint explainability + fairness audit before launch.
2. **Auditability as Engineering Discipline:** A reproducible audit script that runs deterministically on held-out test data and outputs a structured `audit_report.json` + Model Card prevents last-minute fire drills and gives product, legal, and MLOps a single source of truth.

---

## 1. Architectural & Mathematical Foundations

### The 5-Stage Production Audit Architecture

```mermaid
flowchart LR
    S1["Stage 1: Global XAI\nPFI + Proxy Check"] --> S2["Stage 2: Local XAI\nSHAP + Counterfactuals"]
    S2 --> S3["Stage 3: Fairness Slice\nTPR, FPR, PPV, ECE + CIs"]
    S3 --> S4["Stage 4: Mitigation\nReweight / Thresholds + Pareto"]
    S4 --> S5["Stage 5: Model Card\nGate Check & Sign-Off"]
```

> [!model]
> Think of a **full model audit** like a pre-flight aircraft inspection: global XAI checks the wings and engines (structural features & proxies), local XAI tests individual control surfaces (reason codes & recourse), fairness slicing checks balance under load, and the Model Card is the signed flight release.

### Quantitative Audit Decision Matrix

At Stage 5, the auditor evaluates the candidate model against explicit thresholds across four dimensions:

$$\text{Pass} \iff \big(\text{AUC} \ge \tau_{\text{auc}}\big) \;\land\; \big(\max_g \text{ECE}_g \le \tau_{\text{ece}}\big) \;\land\; \big(|\text{TPR}_0 - \text{TPR}_1| \le \tau_{\text{tpr}}\big) \;\land\; \big(\text{RecourseRate} \ge \tau_{\text{rec}}\big)$$

### Hand-Worked Numeric Audit Example

Consider a credit classifier evaluated on a held-out test set ($N = 1,000$, Group 0: $n=600$, Group 1: $n=400$):
- **Baseline Model:**
  - Overall $\text{Accuracy} = 0.810$, $\text{TPR}_0 = 0.84$, $\text{TPR}_1 = 0.62$ ($\Delta \text{TPR} = 0.22$ — **FAIL**), $\text{FPR}_0 = 0.14$, $\text{FPR}_1 = 0.11$.
  - Global PFI shows `proxy_zip` has the #1 importance ($+0.095$ loss increase), while `income` is #2 ($+0.062$).
- **Mitigated Model (removing/downweighting proxy + group-calibrated validation thresholds):**
  - Overall $\text{Accuracy} = 0.802$ ($-0.008$), $\text{TPR}_0 = 0.79$, $\text{TPR}_1 = 0.77$ ($\Delta \text{TPR} = 0.02 \le 0.05$ — **PASS**), $\text{FPR}_0 = 0.13$, $\text{FPR}_1 = 0.15$ ($\Delta \text{FPR} = 0.02$ — **PASS**).
  - Counterfactual recourse check: $92\%$ of rejected applicants have a valid actionable counterfactual within MAD-cost $\le 1.5$.
  - **Verdict:** **GO** (documented in Model Card `v1.1.0`).

> [!pitfall]
> **Auditing on the same split used to tune mitigation.** If you fit post-processing thresholds or select $\lambda$ on a dataset and then report the audit metrics on that same dataset, your fairness and accuracy numbers are optimistically biased. Always hold out an untouched **audit test set**.

### Comparison Table: Audit Verdict Levels

| Verdict | Criteria | Required Action |
| :--- | :--- | :--- |
| **GO** | All utility, calibration, fairness, and XAI checks pass on untouched test split | Promote to production; enable drift & slice monitoring |
| **CONDITIONAL GO** | Minor warning on low-$n$ slice or small recourse gap; core parity passes | Deploy behind feature flag / human-in-the-loop with 30-day review |
| **NO-GO** | Proxy leakage, severe TPR/FPR gap, or broken calibration | Block release; remediate data/features/model and re-audit |

---

## 2. Production Implementation & Try It Live

Below is a complete, self-contained **end-to-end XAI & Fairness audit** in pure Python. It trains a logistic credit model on synthetic data containing a hidden proxy feature, runs:
1. **Stage 1 (Global XAI):** Permutation Feature Importance (PFI) revealing proxy reliance.
2. **Stage 2 (Local XAI):** Exact linear SHAP attributions + actionable counterfactual recourse check for a rejected applicant.
3. **Stage 3 (Fairness Audit):** Group TPR, FPR, PPV, and Selection Rate.
4. **Stage 4 (Mitigation):** Validation-tuned post-processing thresholds for Equal Opportunity, evaluated on an untouched test split.
5. **Stage 5 (Model Card Verdict):** Automated Go/No-Go gate check.

### Try It Live (Browser Python)

```python
import math
import random

random.seed(2026)

def sigmoid(z):
    return 1.0 / (1.0 + math.exp(-max(-30.0, min(30.0, z))))

# Generate synthetic lending dataset:
# features = [income_norm, debt_norm, zip_proxy], sensitive group a in {0, 1}
def make_data(n):
    rows = []
    for _ in range(n):
        a = 0 if random.random() < 0.6 else 1
        inc = random.gauss(0.3 if a == 0 else -0.2, 1.0)
        debt = random.gauss(-0.1 if a == 0 else 0.2, 1.0)
        zip_proxy = (0.85 if a == 1 else -0.65) + random.gauss(0.0, 0.35)
        # True label depends on inc & debt, plus noisy historical bias via zip_proxy
        prob_y = sigmoid(1.3 * inc - 1.2 * debt - 0.6 * zip_proxy)
        y = 1 if random.random() < prob_y else 0
        rows.append(([inc, debt, zip_proxy], a, y))
    return rows

train_data = make_data(600)
val_data = make_data(300)
test_data = make_data(400)

# Train simple logistic regression via SGD
w = [0.0, 0.0, 0.0]
b = 0.0
lr = 0.1
for _ in range(35):
    for x, _, y in train_data:
        p = sigmoid(sum(wj * xj for wj, xj in zip(w, x)) + b)
        err = p - y
        for j in range(3):
            w[j] -= lr * 0.02 * (err * x[j] + 0.01 * w[j])
        b -= lr * 0.02 * err

def predict_prob(x):
    return sigmoid(sum(wj * xj for wj, xj in zip(w, x)) + b)

def log_loss(rows):
    eps = 1e-9
    total = 0.0
    for x, _, y in rows:
        p = max(eps, min(1.0 - eps, predict_prob(x)))
        total += -(y * math.log(p) + (1 - y) * math.log(1 - p))
    return total / len(rows)

# Stage 1: Global PFI on validation set
feat_names = ["income_norm", "debt_norm", "zip_proxy"]
base_ll = log_loss(val_data)
print("=== STAGE 1: GLOBAL PFI (Validation Log-Loss Increase) ===")
for j, name in enumerate(feat_names):
    col = [r[0][j] for r in val_data]
    random.shuffle(col)
    perm_rows = []
    for i, (x, a, y) in enumerate(val_data):
        xp = list(x)
        xp[j] = col[i]
        perm_rows.append((xp, a, y))
    print(f"  PFI({name:11s}) = {log_loss(perm_rows) - base_ll:+.4f}")

# Stage 2: Local Linear SHAP (margin space) + Counterfactual for a rejected applicant
means = [sum(r[0][j] for r in train_data) / len(train_data) for j in range(3)]
rejected = next(r for r in test_data if predict_prob(r[0]) < 0.45 and r[1] == 1)
x_rej, a_rej, _ = rejected
margin = sum(w[j] * x_rej[j] for j in range(3)) + b
phi_0 = sum(w[j] * means[j] for j in range(3)) + b
phis = [w[j] * (x_rej[j] - means[j]) for j in range(3)]
print("\n=== STAGE 2: LOCAL SHAP & ACTIONABLE COUNTERFACTUAL ===")
print(f"  Rejected applicant (group={a_rej}): P(approve)={predict_prob(x_rej):.3f}, margin={margin:.3f}")
for name, phi in zip(feat_names, phis):
    print(f"  SHAP({name:11s}) = {phi:+.4f}")
# Counterfactual: lock zip_proxy (index 2), adjust income_norm & debt_norm
best_cf = None
best_cost = 1e9
for _ in range(1500):
    cand = [x_rej[0] + random.uniform(0.0, 2.5), x_rej[1] - random.uniform(0.0, 2.5), x_rej[2]]
    if predict_prob(cand) >= 0.55:
        cost = abs(cand[0] - x_rej[0]) + abs(cand[1] - x_rej[1])
        if cost < best_cost:
            best_cost = cost
            best_cf = cand
print(f"  Actionable CF (zip locked): inc={best_cf[0]:.2f}, debt={best_cf[1]:.2f}, P={predict_prob(best_cf):.3f}")

# Stage 3 & 4: Fairness Metrics & Validation-Tuned Post-Processing on Untouched Test Split
def slice_eval(rows, t0, t1):
    res = {}
    correct = 0
    for g, t in ((0, t0), (1, t1)):
        sub = [(y, 1 if predict_prob(x) >= t else 0) for x, a, y in rows if a == g]
        tp = sum(1 for y, yp in sub if y == 1 and yp == 1)
        fn = sum(1 for y, yp in sub if y == 1 and yp == 0)
        fp = sum(1 for y, yp in sub if y == 0 and yp == 1)
        tn = sum(1 for y, yp in sub if y == 0 and yp == 0)
        correct += tp + tn
        res[g] = {"tpr": tp / (tp + fn), "fpr": fp / (fp + tn), "sr": (tp + fp) / len(sub)}
    return correct / len(rows), res

acc_base, s_base = slice_eval(test_data, 0.50, 0.50)
print("\n=== STAGE 3: BASELINE TEST FAIRNESS (t0=0.50, t1=0.50) ===")
print(f"  Acc={acc_base:.3f} | TPR0={s_base[0]['tpr']:.3f}, TPR1={s_base[1]['tpr']:.3f}, gap={abs(s_base[0]['tpr']-s_base[1]['tpr']):.3f}")

# Tune (t0, t1) on val_data for Equal Opportunity (|TPR0 - TPR1| <= 0.03)
best_t = (0.50, 0.50)
best_val_acc = -1.0
for i in range(30, 71, 2):
    for j in range(30, 71, 2):
        va, vs = slice_eval(val_data, i / 100.0, j / 100.0)
        if abs(vs[0]["tpr"] - vs[1]["tpr"]) <= 0.03 and va > best_val_acc:
            best_val_acc = va
            best_t = (i / 100.0, j / 100.0)

acc_mit, s_mit = slice_eval(test_data, best_t[0], best_t[1])
gap_mit = abs(s_mit[0]["tpr"] - s_mit[1]["tpr"])
verdict = "GO" if (acc_mit >= 0.70 and gap_mit <= 0.06) else "NO-GO"
print("\n=== STAGE 4 & 5: MITIGATED TEST AUDIT & MODEL CARD VERDICT ===")
print(f"  Tuned thresholds: t0={best_t[0]:.2f}, t1={best_t[1]:.2f}")
print(f"  Acc={acc_mit:.3f} | TPR0={s_mit[0]['tpr']:.3f}, TPR1={s_mit[1]['tpr']:.3f}, gap={gap_mit:.3f}")
print(f"  AUDIT VERDICT: {verdict}")
```

---

## 3. Common Pitfalls & Case Study

### Common Pitfalls

1. **Auditing Only Once at Launch:** Population drift and feature-pipeline changes can reintroduce bias months after launch. Run the fairness & XAI audit on a recurring schedule (e.g., weekly on delayed-label cohorts).
2. **Ignoring Disparities in Recourse Cost:** Even if TPR is equalized, one group may face $2\times$ higher counterfactual distance (harder to flip a rejection). Audit mean recourse cost by group too!
3. **Splitting Governance from Code:** Keep the audit script, policy thresholds, and generated Model Card in the same repository as the training pipeline.

### Case Study: Catching a Proxy-Driven Disparity Before Launch

During a pre-launch capstone audit of a small-business loan model, global PFI revealed that `merchant_category_legacy_code` accounted for 31% of log-loss reduction. Disaggregated slicing showed a 19% TPR gap for minority-owned sole proprietorships concentrated in specific legacy codes. Removing the noisy legacy code, adding verified 12-month cash-flow stability features, and re-calibrating cutoffs cut the TPR gap to 3.1%, improved overall AUC by $+0.012$, and earned an unambiguous **GO** verdict in the Model Card.

---

> [!cheatsheet] Capstone Model Audit — Master Cheat Sheet
> ### 1. 5-Stage Audit Workflow
> - **Stage 1 (Global XAI):** PFI / ALE on validation data to catch leakage and proxy reliance.
> - **Stage 2 (Local XAI):** SHAP Efficiency check + constrained counterfactual recourse feasibility.
> - **Stage 3 (Fairness Slice):** Group & intersectional TPR, FPR, PPV, ECE with confidence intervals.
> - **Stage 4 (Mitigation):** Tune pre/in/post-processing on validation split; verify Pareto frontier on untouched test split.
> - **Stage 5 (Model Card):** Enforce automated release gate and emit Go / Conditional-Go / No-Go verdict.
>
> ### 2. Final Sign-Off Checklist
> - [ ] Global PFI/SHAP confirms no target leakage or dominant proxy reliance
> - [ ] Local explanations are faithful, stable, and yield actionable counterfactuals
> - [ ] Disaggregated test metrics pass utility, calibration, and fairness thresholds
> - [ ] Versioned Model Card with out-of-scope uses and drift triggers is committed

---

## Interview questions

> [!interview]
> **Walk me through how you would conduct an end-to-end Explainability and Fairness audit on a new production credit model.**  
> First, inspect global PFI/ALE/SHAP on validation data to detect target leakage or correlated proxies. Second, verify local SHAP additivity and test constrained counterfactual recourse on rejected cases. Third, compute disaggregated confusion-matrix metrics (TPR, FPR, PPV) and calibration ECE across demographic and intersectional slices with confidence intervals. Fourth, if disparities exceed policy thresholds, apply targeted mitigation tuned on validation data and verify the Pareto frontier on an untouched test split. Finally, record everything in a versioned, CI-gated Model Card.

> [!interview]
> **Why is auditing counterfactual recourse cost across groups a valuable addition to standard TPR/FPR metrics?**  
> Two groups can have equal TPR yet face very different recourse burdens—for example, rejected applicants in Group 1 might need $3\times$ larger income or debt changes to cross the decision boundary. Auditing group-level recourse cost and feasibility ensures equal opportunity for appeal.

> [!interview]
> **What is the difference between a "GO", "CONDITIONAL GO", and "NO-GO" audit verdict?**  
> "GO" means all utility, calibration, fairness, and XAI checks pass on the untouched test split. "CONDITIONAL GO" applies when core metrics pass but a low-sample slice or minor recourse gap requires feature-flagging, human-in-the-loop review, and a timed re-audit. "NO-GO" blocks release due to proxy leakage, broken calibration, or policy-violating error disparities.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Capstone Audit Quiz](/practice/quiz/ml-xai-capstone-audit-fairness/).

<details>
<summary><strong>1. Why does a full audit combine global XAI with disaggregated fairness slicing?</strong></summary>

Fairness slicing tells you *which* group has an error disparity, while global XAI (PFI/SHAP) reveals *which* features or proxies inside the model are driving that disparity.
</details>

<details>
<summary><strong>2. Why must mitigation hyperparameters or group thresholds be tuned on validation data rather than the final audit test split?</strong></summary>

Tuning on the audit test split leaks test information into the thresholds, producing optimistically biased accuracy and fairness estimates.
</details>

<details>
<summary><strong>3. In the capstone counterfactual check, why was `zip_proxy` locked during recourse search?</strong></summary>

Because changing a geographic/demographic proxy is either non-actionable or masks true financial recourse; locking it verifies whether legitimate mutable features (`income`, `debt`) can flip the decision.
</details>

<details>
<summary><strong>4. True or False: Passing overall ROC-AUC and excluding sensitive attributes from X guarantees a "GO" audit verdict.</strong></summary>

False. Proxy features can still create severe group TPR/FPR disparities or calibration failures that only disaggregated auditing uncovers.
</details>

<details>
<summary><strong>5. What does a "CONDITIONAL GO" verdict typically require?</strong></summary>

Deployment behind a controlled rollout (feature flag or human-in-the-loop review) paired with targeted data collection and a scheduled re-audit.
</details>

<details>
<summary><strong>6. Why should fairness and XAI audits run periodically after deployment rather than only at launch?</strong></summary>

Data drift, schema changes, and shifting user demographics can degrade calibration and reintroduce group disparities over time.
</details>

## Summary

- **Unified Audit Pipeline:** Combine global XAI (PFI/ALE), local XAI (SHAP/counterfactuals), disaggregated fairness/calibration slicing, and mitigation into one reproducible workflow.
- **Untouched Test Verification:** Tune mitigations on validation data and verify the Pareto frontier on an untouched test split.
- **Actionable Governance:** Conclude every audit with a versioned Model Card and an explicit Go / Conditional-Go / No-Go verdict.
- **Track Complete:** You have finished **Track 13: Explainability & Fairness**—review the full track in [Track: Explainability and Fairness](../README.md).

---

Previous: [Model Cards and Documentation](../06-model-cards-and-documentation/README.md) · Track overview: [Track: Explainability and Fairness](../README.md)
