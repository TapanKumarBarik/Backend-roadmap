# Fairness: Definitions and Trade-Offs

<!-- hero: hld -->
**Track 13: Explainability & Fairness · Lesson 5 of 8** · Prerequisites: [LIME and Counterfactual Explanations](../03-lime-and-counterfactual-explanations/README.md)

> [!sixty]
> 1. **"Fairness through unawareness" fails.** Dropping sensitive attributes $A$ (race, gender) does not prevent discrimination because correlated proxies (`zip_code`, `browsing_history`) reconstruct $A$ in high-dimensional models.
> 2. **Three core group fairness families measure different things.** **Demographic Parity** equalizes selection rates $P(\hat{Y}=1 \mid A)$; **Equal Opportunity** equalizes True Positive Rates (TPR); **Equalized Odds** equalizes both TPR and FPR.
> 3. **Calibration within groups** requires that a score $S = s$ means the same true outcome probability $P(Y=1 \mid S=s, A=a)$ across every group $a$.
> 4. **The Impossibility Theorem of Fairness (Chouldechova / Kleinberg et al.).** When base rates $P(Y=1 \mid A=a)$ differ across groups and the predictor is imperfect, you **cannot** simultaneously satisfy Calibration, Equal FPR, and Equal FNR (Equalized Odds).
> 5. **Choosing a fairness criterion is a product and policy decision, not a pure math problem.** Equalizing TPR vs. PPV vs. selection rate encodes different ethical and legal values.

## Roadmap

In 2016, a landmark investigation into a widely used criminal risk-scoring algorithm (COMPAS) revealed a stark paradox: the vendor proved their scores were **well-calibrated** across demographic groups, while independent journalists proved the exact same scores had **twice the false-positive rate** for one group compared to another. Both claims were mathematically true at the same time—because when base rates differ, no imperfect classifier can satisfy all fairness definitions simultaneously.

After this lecture you will be able to:
- Define Demographic Parity, Equal Opportunity, Equalized Odds, and Calibration-within-Groups in terms of confusion-matrix probabilities.
- Prove Chouldechova's impossibility relation linking Positive Predictive Value (PPV), base rate $p_a$, FPR, and FNR.
- Explain why "fairness through unawareness" fails in the presence of proxy features.
- Compute group fairness metrics and verify the impossibility trade-off numerically in pure Python.

> [!key]
> Fairness definitions encode competing moral and legal commitments: whenever group base rates differ ($p_0 \ne p_1$) and predictions are imperfect, **Calibration** and **Equalized Odds** are mathematically incompatible.

<!-- play: ml-fairness-tradeoff-lab -->

---

## Why This Matters

Every production ML system that scores people—lending, hiring, healthcare triage, insurance, content moderation—faces unavoidable fairness trade-offs:

1. **The COMPAS Paradox:** If a risk score $S$ is calibrated ($P(Y=1 \mid S=s, A=a) = s$) and Group 1 has a higher base rate $p_1 > p_0$, then Group 1 must have a higher average score, which forces either higher False Positive Rate (FPR) for Group 1 or higher False Negative Rate (FNR) for Group 0.
2. **Disparate Impact vs. Disparate Treatment:** US employment and credit law (e.g., the EEOC 80% / four-fifths rule) often tests **disparate impact** via selection-rate ratios ($\frac{P(\hat{Y}=1 \mid A=1)}{P(\hat{Y}=1 \mid A=0)} \ge 0.80$), which aligns with Demographic Parity—even when base rates or qualifications differ.
3. **Engineering Consequence:** Optimizing a model for one fairness metric in isolation will silently degrade another. Teams must select the primary metric *before* modeling, aligned with domain harms (e.g., false negatives in cancer screening vs. false positives in fraud blocking).

---

## 1. Architectural & Mathematical Foundations

Let $A \in \{0, 1\}$ be a sensitive group attribute, $Y \in \{0, 1\}$ be the true outcome, $S \in [0, 1]$ be a predicted probability score, and $\hat{Y} \in \{0, 1\}$ be a binary decision.

```mermaid
flowchart TD
    Model["Score S & Decision Y_hat"] --> Type{"Which Fairness Axis?"}
    Type -->|"Outcome Independence"| DP["Demographic Parity\nP(Y_hat=1 | A=0) = P(Y_hat=1 | A=1)"]
    Type -->|"Error-Rate Parity"| EO["Equalized Odds / Equal Opportunity\nEqual TPR (and Equal FPR)"]
    Type -->|"Score Meaning Parity"| Cal["Predictive Parity / Calibration\nP(Y=1 | S=s, A=a) = s"]
    EO -.->|"Impossible together if p_0 != p_1"| Cal
```

> [!model]
> Think of **Demographic Parity** as *equal admission rates* regardless of background, **Equalized Odds** as *equal error rates* for equally qualified/unqualified individuals, and **Calibration** as *a 70% forecast meaning 70% rain* in every neighborhood.

### Formal Definitions

1. **Demographic Parity (Statistical Parity):**
   $$P(\hat{Y}=1 \mid A=0) = P(\hat{Y}=1 \mid A=1)$$
   Often measured as **Demographic Parity Difference** ($|\text{SR}_1 - \text{SR}_0|$) or **Disparate Impact Ratio** ($\min(\text{SR}_1/\text{SR}_0, \text{SR}_0/\text{SR}_1) \ge 0.80$).

2. **Equal Opportunity (TPR Parity):**
   $$P(\hat{Y}=1 \mid Y=1, A=0) = P(\hat{Y}=1 \mid Y=1, A=1)$$
   Qualified individuals ($Y=1$) have the same chance of being selected across groups.

3. **Equalized Odds (Separation):**
   $$P(\hat{Y}=1 \mid Y=y, A=0) = P(\hat{Y}=1 \mid Y=y, A=1) \quad \forall y \in \{0, 1\}$$
   Requires **both** equal TPR and equal FPR across groups.

4. **Calibration / Predictive Parity (Sufficiency):**
   $$P(Y=1 \mid S=s, A=a) = s \quad \forall a, s \qquad \text{(or for binary } \hat{Y}: \; \text{PPV}_0 = \text{PPV}_1\text{)}$$

### Chouldechova's Impossibility Theorem (Exact Identity)

For any group $a$ with base rate $p_a = P(Y=1 \mid A=a)$, Positive Predictive Value $\text{PPV}_a = P(Y=1 \mid \hat{Y}=1, A=a)$, False Positive Rate $\text{FPR}_a$, and False Negative Rate $\text{FNR}_a$ ($\text{TPR}_a = 1 - \text{FNR}_a$), Bayes' rule gives the exact identity:
$$\text{FPR}_a = \frac{p_a}{1 - p_a} \cdot \frac{1 - \text{PPV}_a}{\text{PPV}_a} \cdot (1 - \text{FNR}_a)$$
Look at what this equation proves immediately:
- If $\text{PPV}_0 = \text{PPV}_1$ (Predictive Parity) and $p_0 \ne p_1$ (different base rates) and the classifier is imperfect ($\text{PPV} < 1$, $\text{FNR} > 0$), then **$\text{FPR}_0 = \text{FPR}_1$ and $\text{FNR}_0 = \text{FNR}_1$ cannot both hold!**

### Hand-Worked Numeric Example

Suppose Group 0 has base rate $p_0 = 0.20$ and Group 1 has base rate $p_1 = 0.40$.
We enforce **Predictive Parity** ($\text{PPV}_0 = \text{PPV}_1 = 0.75$) and **Equal Opportunity** ($\text{TPR}_0 = \text{TPR}_1 = 0.80$, so $\text{FNR}_0 = \text{FNR}_1 = 0.20$).
Plug into Chouldechova's identity:
- Group 0:
  $$\text{FPR}_0 = \frac{0.20}{0.80} \cdot \frac{1 - 0.75}{0.75} \cdot 0.80 = 0.25 \cdot \frac{1}{3} \cdot 0.80 = 0.0667 \; (6.67\%)$$
- Group 1:
  $$\text{FPR}_1 = \frac{0.40}{0.60} \cdot \frac{1 - 0.75}{0.75} \cdot 0.80 = \frac{2}{3} \cdot \frac{1}{3} \cdot 0.80 = 0.1778 \; (17.78\%)$$
Even though $\text{PPV}$ and $\text{TPR}$ are identical, Group 1's $\text{FPR}$ is **$2.67\times$ higher** than Group 0's!

> [!pitfall]
> **Using "Fairness Through Unawareness" (simply deleting protected columns).** Removing `race` or `gender` does not make a model fair; in fact, it prevents you from even *measuring* group disparities during evaluation. Always retain protected attributes in a locked audit table to measure fairness, even if they are excluded from model inputs.

### Comparison Table: Choosing a Fairness Criterion

| Criterion | What It Equalizes | When to Prefer It | Key Limitation |
| :--- | :--- | :--- | :--- |
| **Demographic Parity** | Selection rate $P(\hat{Y}=1 \mid A)$ | Legal/policy mandates for equal representation (e.g., 80% rule in outreach) | Ignores true label $Y$; can force selecting unqualified candidates if base rates differ |
| **Equal Opportunity** | True Positive Rate (TPR) | Positive outcome is beneficial & scarce (loans, hiring, scholarships) | Allows differing FPR across groups |
| **Equalized Odds** | Both TPR and FPR | High-stakes symmetric errors (bail, fraud suspension, clinical triage) | Incompatible with calibration if base rates differ |
| **Calibration / PPV Parity** | $P(Y=1 \mid S=s, A)$ | Risk scores used by human decision-makers as probability estimates | Forces unequal FPR/FNR when base rates differ |

---

## 2. Production Implementation & Try It Live

In production fairness pipelines, every binary classifier evaluation logs a **per-group confusion matrix** (`TP`, `FP`, `TN`, `FN`) for each sensitive slice $A = a$, computing Selection Rate, TPR, FPR, PPV, and Calibration ECE side-by-side.

### Try It Live (Browser Python)

This pure-Python script computes **Demographic Parity**, **Equal Opportunity**, **Equalized Odds**, and **PPV** across two groups with different base rates, and verifies **Chouldechova's exact identity**.

```python
def group_metrics(y_true, y_pred):
    tp = sum(1 for yt, yp in zip(y_true, y_pred) if yt == 1 and yp == 1)
    fp = sum(1 for yt, yp in zip(y_true, y_pred) if yt == 0 and yp == 1)
    tn = sum(1 for yt, yp in zip(y_true, y_pred) if yt == 0 and yp == 0)
    fn = sum(1 for yt, yp in zip(y_true, y_pred) if yt == 1 and yp == 0)
    n = len(y_true)
    base_rate = (tp + fn) / n
    sel_rate = (tp + fp) / n
    tpr = tp / (tp + fn)
    fpr = fp / (fp + tn)
    ppv = tp / (tp + fp)
    return {"base_rate": base_rate, "sel_rate": sel_rate, "tpr": tpr, "fpr": fpr, "ppv": ppv}

# Construct synthetic predictions matching our hand-worked example:
# Group 0 (n=300): p0=0.20 (60 pos, 240 neg), TPR=0.80 (48 TP, 12 FN), PPV=0.75 (16 FP, 224 TN)
y0_true = [1]*60 + [0]*240
y0_pred = [1]*48 + [0]*12 + [1]*16 + [0]*224

# Group 1 (n=300): p1=0.40 (120 pos, 180 neg), TPR=0.80 (96 TP, 24 FN), PPV=0.75 (32 FP, 148 TN)
y1_true = [1]*120 + [0]*180
y1_pred = [1]*96 + [0]*24 + [1]*32 + [0]*148

m0 = group_metrics(y0_true, y0_pred)
m1 = group_metrics(y1_true, y1_pred)

for name, m in [("Group 0", m0), ("Group 1", m1)]:
    # Verify Chouldechova identity: FPR = (p/(1-p)) * ((1-PPV)/PPV) * TPR
    rhs = (m["base_rate"] / (1.0 - m["base_rate"])) * ((1.0 - m["ppv"]) / m["ppv"]) * m["tpr"]
    assert abs(m["fpr"] - rhs) < 1e-9
    print(f"{name}: base={m['base_rate']:.2f}, sel={m['sel_rate']:.4f}, TPR={m['tpr']:.2f}, PPV={m['ppv']:.2f}, FPR={m['fpr']:.4f}")

dp_diff = abs(m1["sel_rate"] - m0["sel_rate"])
di_ratio = min(m0["sel_rate"], m1["sel_rate"]) / max(m0["sel_rate"], m1["sel_rate"])
fpr_ratio = m1["fpr"] / m0["fpr"]
print(f"Demographic Parity Diff = {dp_diff:.4f} | Disparate Impact Ratio = {di_ratio:.4f}")
print(f"TPR Gap = {abs(m1['tpr'] - m0['tpr']):.4f} | PPV Gap = {abs(m1['ppv'] - m0['ppv']):.4f} | FPR Ratio = {fpr_ratio:.2f}x")
```

---

## 3. Common Pitfalls & Case Study

### Common Pitfalls

1. **Evaluating Fairness on Uncalibrated Scores:** Comparing raw tree margins across groups without calibrating can create artificial threshold disparities.
2. **Ignoring Intersectional Subgroups:** A model can pass Equal Opportunity on `gender` alone and `age` alone while severely failing `older_women` (intersectionality). Always slice on $A_1 \times A_2$ when sample sizes allow.
3. **Treating the 80% Rule as a Universal Pass/Fail:** The EEOC four-fifths rule is a screening heuristic for selection-rate disparity, not a substitute for error-rate (TPR/FPR) analysis in clinical or safety-critical domains.

### Case Study: Resolving a Hiring-Screener Dispute

A recruiting platform built a resume-screening model and enforced **Calibration** ($\text{PPV} = 0.70$) across candidate cohorts. During an external audit, an advocacy group flagged that Cohort B had a higher False Negative Rate (qualified candidates rejected) due to differing historical base rates in the training labels. Because the product's primary harm was missing qualified applicants (a beneficial opportunity), the team switched its fairness objective to **Equal Opportunity** (equalizing TPR across cohorts via group-calibrated thresholds) and documented the resulting PPV trade-off in their governance review.

---

> [!cheatsheet] Fairness Definitions & Trade-Offs — Master Cheat Sheet
> ### 1. Core Definitions
> - **Demographic Parity:** $P(\hat{Y}=1 \mid A=0) = P(\hat{Y}=1 \mid A=1)$ (Disparate Impact Ratio $\ge 0.80$).
> - **Equal Opportunity:** $\text{TPR}_0 = \text{TPR}_1$.
> - **Equalized Odds:** $\text{TPR}_0 = \text{TPR}_1$ **and** $\text{FPR}_0 = \text{FPR}_1$.
> - **Calibration / Predictive Parity:** $P(Y=1 \mid S=s, A=a) = s$ (and $\text{PPV}_0 = \text{PPV}_1$).
>
> ### 2. Fairness Design Checklist
> - [ ] Never rely on "fairness through unawareness"; retain protected attributes in a secure audit table
> - [ ] Report Selection Rate, TPR, FPR, PPV, and Calibration ECE per group and intersectional slice
> - [ ] Choose the primary fairness metric based on domain harm (false positive vs. false negative cost)
> - [ ] Explicitly document the impossibility trade-off when base rates differ across groups

---

## Interview questions

> [!interview]
> **Why does "fairness through unawareness" (dropping race/gender from features) fail to make a model fair?**  
> In real-world tabular data, non-sensitive features like `zip_code`, `school`, `income`, or `browsing_history` correlate strongly with protected attributes. Complex models reconstruct the sensitive attribute through these proxies while leaving engineers blind to the disparity if they also drop the attribute from evaluation.

> [!interview]
> **State Chouldechova's Impossibility Theorem of Fairness and its practical implication.**  
> For any imperfect classifier ($\text{PPV} < 1$, $\text{FNR} > 0$), $\text{FPR}_a = \frac{p_a}{1 - p_a}\frac{1 - \text{PPV}_a}{\text{PPV}_a}(1 - \text{FNR}_a)$. Whenever group base rates $p_0 \ne p_1$ differ, a model cannot simultaneously achieve Predictive Parity ($\text{PPV}_0 = \text{PPV}_1$) and Equalized Odds ($\text{FPR}_0 = \text{FPR}_1$ and $\text{FNR}_0 = \text{FNR}_1$). Teams must choose which criterion aligns with product harms.

> [!interview]
> **When would you choose Equal Opportunity over Demographic Parity?**  
> Choose Equal Opportunity when the positive prediction is a beneficial outcome (e.g., loan approval, job interview, scholarship) and ground-truth qualification $Y=1$ is reliable, so that qualified individuals in every group have an equal chance of selection ($\text{TPR}_0 = \text{TPR}_1$) without forcing equal selection rates when base rates differ.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Fairness Definitions & Trade-Offs Quiz](/practice/quiz/ml-xai-fairness-definitions-tradeoffs/).

<details>
<summary><strong>1. Why does simply removing `gender` from the training features not guarantee gender fairness?</strong></summary>

Correlated proxy features (such as occupation, hobbies, or ZIP code) allow the model to infer gender indirectly, a failure known as redundant encoding.
</details>

<details>
<summary><strong>2. What is the difference between Equal Opportunity and Equalized Odds?</strong></summary>

Equal Opportunity requires equal True Positive Rates ($\text{TPR}_0 = \text{TPR}_1$) across groups, whereas Equalized Odds requires **both** equal TPR and equal False Positive Rates ($\text{FPR}_0 = \text{FPR}_1$).
</details>

<details>
<summary><strong>3. What does the EEOC 80% (four-fifths) rule measure?</strong></summary>

It checks whether the selection rate $P(\hat{Y}=1 \mid A=a)$ of a disadvantaged group is at least $80\%$ of the selection rate of the highest-selected group (a Demographic Parity ratio check).
</details>

<details>
<summary><strong>4. Under Chouldechova's impossibility theorem, what two conditions force Calibration and Equalized Odds to conflict?</strong></summary>

Differing group base rates ($p_0 \ne p_1$) and an imperfect classifier (non-zero error rates).
</details>

<details>
<summary><strong>5. True or False: If a risk score is perfectly calibrated within every demographic group, its False Positive Rate must also be equal across those groups.</strong></summary>

False. When base rates differ, equal calibration/PPV forces different FPR and/or FNR across groups.
</details>

<details>
<summary><strong>6. What is intersectional fairness slicing?</strong></summary>

Evaluating fairness metrics on combinations of sensitive attributes (e.g., `gender x age_group`) rather than one attribute at a time, because subgroup disparities can hide inside marginal averages.
</details>

## Summary

- **Unawareness Fails:** Dropping sensitive columns leaves proxy discrimination intact and blinds evaluation.
- **Core Metrics:** Demographic Parity (selection rates), Equal Opportunity (TPR), Equalized Odds (TPR + FPR), and Calibration (PPV / score reliability).
- **Impossibility Theorem:** When base rates differ and predictions are imperfect, Calibration and Equalized Odds cannot both hold.
- **Up Next:** [Measuring and Reducing Bias](../05-measuring-and-reducing-bias/README.md) covers pre-processing, in-processing, and post-processing mitigation strategies.

---

Previous: [LIME and Counterfactual Explanations](../03-lime-and-counterfactual-explanations/README.md) · Next: [Measuring and Reducing Bias](../05-measuring-and-reducing-bias/README.md) · Track overview: [Track: Explainability and Fairness](../README.md)
