# Module 08: Capstone: Analyse an Experiment End to End

<!-- hero: hld -->
**Track 11: Probability & Statistics for ML · Lesson 9 of 9** · Prerequisites: [Module 05: The Maths of A/B Tests](../05-the-maths-of-a-b-tests/README.md), [Module 06: Bayesian Inference: Priors and Posteriors](../06-bayesian-inference-priors-and-posteriors/README.md), and [Module 07: The Bootstrap and Resampling](../07-the-bootstrap-and-resampling/README.md)

> [!sixty]
> 1. **Follow a strict 6-gate analysis pipeline.** Integrity (SRM + invariant checks) $\to$ Primary Metric (CUPED + Delta/Cluster SE) $\to$ Guardrails (FDR-controlled) $\to$ Segment Heterogeneity $\to$ Bayesian Risk Check $\to$ Ship/Iterate/Rollback.
> 2. **Simpson's Paradox reverses aggregate results when mix shifts.** Always check whether segment weights changed (e.g., mobile vs. desktop) before celebrating an aggregate lift.
> 3. **Winsorize or bootstrap skewed revenue.** A single $50{,}000 whale order can flip a $t$-test; cap extreme outliers (e.g., 99.5th percentile) or verify with a cluster bootstrap.
> 4. **Guardrail metrics protect against local optimization.** A ranking model that lifts clicks by $+3\%$ while spiking p99 latency by $+80\text{ ms}$ or refunds by $+0.5\%$ is a net regression.
> 5. **Statistical significance $\ne$ launch readiness.** Ship only when the lower CI bound clears practical/ROI thresholds, guardrails pass, and novelty/carryover effects stabilize.

> **Estimated Reading Time:** 50 minutes  
> **Target Audience:** ML Engineers and Data Scientists running end-to-end production experiment reviews and launch-gate sign-offs

> [!TIP]
> **The Golden Rule of Experiment Analysis:** **Never make a ship decision from a single $p$-value.** A complete experiment readout proves randomization integrity (SRM), quantifies uncertainty on the primary metric (frequentist CI + Bayesian expected loss), checks guardrails with multiplicity control, and audits segments for Simpson's Paradox or outlier distortion.

## Roadmap

In real ML teams, you rarely receive a clean textbook array of i.i.d. numbers. You receive messy event logs with user-level clustering, pre-experiment covariates, skewed revenue tails, multiple guardrail metrics, and segment breakdowns that can contradict the aggregate headline. This capstone synthesizes all eight preceding modules into a single, repeatable **end-to-end experiment review pipeline**.

After this lecture you will be able to:
- Execute a complete 6-gate A/B experiment audit from raw user-level logs to a defensible launch decision.
- Diagnose and resolve Sample Ratio Mismatch (SRM), whale outlier distortion, and Simpson's Paradox in real experiment data.
- Combine CUPED variance reduction, bootstrap CIs for skewed metrics, and Benjamini-Hochberg FDR across guardrails.
- Produce an executive-ready decision memo pairing frequentist intervals with Bayesian Expected Loss.

> [!key]
> End-to-end experiment analysis is a gated pipeline: verify randomization (SRM), reduce variance safely (CUPED), validate skewed/clustered metrics (bootstrap), control guardrail multiplicity (FDR), and decide on practical effect size + risk.

<!-- play: ml-ab-power-lab -->

---

## Why This Matters

In 2023, a subscription ML team tested a personalized checkout upsell banner (`Treatment`) against the standard flow (`Control`) over 14 days with $100{,}000$ users. The initial automated dashboard looked like a slam dunk:
- **Aggregate Conversion:** $+0.8\%$ relative lift ($p = 0.018$)
- **Average Revenue per User (ARPU):** $+\$0.42$ ($p = 0.041$)

Before signing off, a staff data scientist ran a full end-to-end audit and uncovered two hidden traps:
1. **Whale Outlier Distortion:** Two enterprise accounts in Treatment placed bulk annual orders totaling $\$92{,}000$. Removing or Winsorizing at the $99.5\text{th}$ percentile flipped ARPU from $+\$0.42$ ($p = 0.041$) to $+\$0.04$ ($p = 0.72$)!
2. **Guardrail & Simpson's Paradox Check:** Treatment lifted desktop conversion slightly ($+0.2\%$) but caused a $+1.9\%$ **cancellation/refund rate** within 7 days (FDR-adjusted $q = 0.004$) because mobile users accidentally tapped the pre-checked upsell.

Without the end-to-end checklist, the team would have shipped a feature that annoyed mobile users and generated zero true net revenue.

---

## 1. The 6-Gate Experiment Review Architecture

> [!model]
> Think of an experiment readout as **an aircraft pre-flight checklist**: you do not average all dashboard gauges into one score—you pass sequential gates (SRM integrity $\to$ primary metric $\to$ guardrails $\to$ outliers/segments $\to$ risk), and failing Gate 1 aborts the flight immediately.

```mermaid
flowchart TD
    G1["Gate 1: Data & Randomization Integrity<br/>SRM chi-square (p > 0.001), AA-period check"] -->|"Fail"| Stop["STOP: Debug pipeline"]
    G1 -->|"Pass"| G2["Gate 2: Primary Metric<br/>CUPED ATE + 95% CI + Bootstrap check"]
    G2 --> G3["Gate 3: Guardrail Metrics<br/>Latency, refunds, crashes (BH-FDR)"]
    G3 --> G4["Gate 4: Robustness & Segments<br/>Outlier Winsorization, Simpson's Paradox"]
    G4 --> G5["Gate 5: Bayesian Risk Check<br/>P(T > C) & Expected Loss"]
    G5 --> Dec{"Ship / Iterate / Rollback"}
```

---

## 2. Step-by-Step Analytical Walkthrough

### Gate 1: Integrity & SRM
- **Split Check:** Verify observed $(n_C, n_T)$ against target $(0.5, 0.5)$ using $\chi^2 = \frac{(n_T - n_C)^2}{n_C + n_T}$. Require $p \ge 0.001$.
- **Pre-Experiment Balance (AA Check):** Confirm pre-experiment metric $\bar{X}_T - \bar{X}_C$ is near zero ($p > 0.05$).

### Gate 2: Primary Metric with CUPED & Bootstrap
- Compute user-level $Y_i^{\text{CUPED}} = Y_i - \theta(X_i - \bar{X})$ where $\theta = \frac{\text{Cov}(Y, X)}{\text{Var}(X)}$.
- Verify the $t$-interval against a **non-parametric bootstrap** ($B = 2{,}000$) when $Y$ is right-skewed (e.g., revenue).

### Gate 3: Guardrail Metrics with Benjamini-Hochberg FDR
Suppose you monitor $m = 4$ guardrails (p99 latency, error rate, 7-day refund rate, unsubscribe rate). Sort their $p$-values $p_{(1)} \le \dots \le p_{(m)}$ and reject any guardrail regression where $p_{(k)} \le \frac{k}{m} q$ (with $q = 0.05$ or $0.10$).

### Gate 4: Outliers & Simpson's Paradox
**Simpson's Paradox** occurs when a trend appears in every subgroup (or reverses) when aggregated due to confounding group sizes:

| Segment | Control Conv. | Treatment Conv. | Share of Traffic |
| :--- | :--- | :--- | :--- |
| **Mobile** | $2.0\%$ ($100/5{,}000$) | $2.2\%$ ($176/8{,}000$) | Treatment heavy |
| **Desktop** | $10.0\%$ ($500/5{,}000$) | $10.5\%$ ($210/2{,}000$) | Control heavy |
| **Combined** | **$6.0\%$ ($600/10{,}000$)** | **$3.86\%$ ($386/10{,}000$)** | **Reversed!** |

Notice Treatment wins in **both** Mobile ($2.2\% > 2.0\%$) and Desktop ($10.5\% > 10.0\%$), yet loses in aggregate ($3.86\% < 6.0\%$) because traffic weights shifted! (This also signals an SRM/assignment bug across devices.)

> [!pitfall]
> **Confusing Statistical Significance with Practical Significance:** With $n = 5{,}000{,}000$ users per variant, a $+0.01\%$ conversion lift can have $p = 0.0001$ while generating less revenue than the engineering maintenance cost of the model. Always compare the 95% CI against the **Minimum Practical Effect** ($\text{MPE}$).

### Gate 5: Bayesian Expected Loss & Final Decision Matrix

| Primary CI | Guardrails | Bayesian Expected Loss | Decision |
| :--- | :--- | :--- | :--- |
| Lower bound $> \text{MPE}$ | All pass | $< \epsilon$ | **Ship to 100%** |
| Contains $0$ or $< \text{MPE}$ | Pass | Moderate | **Iterate / Increase power** |
| Any | Regression ($q < 0.05$) | High | **Rollback / Fix regression** |

---

> [!cheatsheet] End-to-End Experiment Analysis — Master Cheat Sheet
> ### 1. The 6-Gate Sequence
> - **Gate 1 (Integrity):** SRM $\chi^2$ ($p \ge 0.001$) + pre-experiment covariate balance.
> - **Gate 2 (Primary):** User-level aggregation + CUPED + Bootstrap check for skew.
> - **Gate 3 (Guardrails):** Benjamini-Hochberg FDR across safety metrics.
> - **Gate 4 (Robustness):** Winsorize extreme whales (99.5th pct) + check segment splits for Simpson's Paradox.
> - **Gate 5 (Risk):** Bayesian $P(T > C)$ and Expected Loss $\mathbb{E}[\max(\mu_C - \mu_T, 0)]$.
> - **Gate 6 (Decision):** Compare 95% CI against Minimum Practical Effect (MPE).
>
> ### 2. Sign-Off Checklist
> - [ ] SRM $p \ge 0.001$ and pre-period AA balance verified
> - [ ] Primary metric analyzed at randomization unit (`user_id`) with CUPED
> - [ ] Skewed revenue checked via Winsorization or bootstrap CI
> - [ ] All guardrails evaluated with multiplicity control (BH-FDR)

---

### Try It Live (Browser Python)

Run this complete pure-Python end-to-end experiment analyzer on simulated user-level A/B data (including pre-experiment spend for CUPED, skewed revenue, and a guardrail check):

```python
import math
import random
import statistics

random.seed(2026)

# Simulate 1,500 Control and 1,510 Treatment users with pre-experiment spend X
n_c, n_t = 1500, 1510
x_c = [max(0.0, random.gauss(40, 12)) for _ in range(n_c)]
x_t = [max(0.0, random.gauss(40, 12)) for _ in range(n_t)]

# Post-experiment spend Y: true lift = +$1.80 + 0.75*X + noise
y_c = [0.75 * x + random.gauss(0, 10) for x in x_c]
y_t = [1.80 + 0.75 * x + random.gauss(0, 10) for x in x_t]

# Gate 1: SRM check (50/50)
tot = n_c + n_t
chi2 = (n_c - tot / 2) ** 2 / (tot / 2) + (n_t - tot / 2) ** 2 / (tot / 2)
p_srm = math.erfc(math.sqrt(chi2 / 2.0))
print(f"[Gate 1] SRM: n_c={n_c}, n_t={n_t}, chi2={chi2:.3f}, p={p_srm:.3f} -> {'PASS' if p_srm >= 0.001 else 'FAIL'}")

# Gate 2: CUPED Primary Metric
x_all = x_c + x_t
y_all = y_c + y_t
mx, my = statistics.mean(x_all), statistics.mean(y_all)
cov_xy = sum((x - mx) * (y - my) for x, y in zip(x_all, y_all)) / (tot - 1)
theta = cov_xy / statistics.variance(x_all)

yc_cup = [y - theta * (x - mx) for x, y in zip(x_c, y_c)]
yt_cup = [y - theta * (x - mx) for x, y in zip(x_t, y_t)]

ate = statistics.mean(yt_cup) - statistics.mean(yc_cup)
se = math.sqrt(statistics.variance(yc_cup) / n_c + statistics.variance(yt_cup) / n_t)
p_val = math.erfc(abs(ate / se) / math.sqrt(2.0))
print(f"[Gate 2] CUPED ATE: +${ate:.2f} | 95% CI: [${ate-1.96*se:.2f}, ${ate+1.96*se:.2f}] | p={p_val:.4f}")

# Gate 3: Bootstrap verification (B=1000)
boot = []
for _ in range(1000):
    sc = [yc_cup[random.randrange(n_c)] for _ in range(n_c)]
    st = [yt_cup[random.randrange(n_t)] for _ in range(n_t)]
    boot.append(statistics.mean(st) - statistics.mean(sc))
boot.sort()
print(f"[Gate 3] Bootstrap 95% CI: [${boot[25]:.2f}, ${boot[975]:.2f}]")

# Gate 4: Bayesian Expected Loss (Normal posterior approx)
draws = [random.gauss(ate, se) for _ in range(10000)]
prob_win = sum(1 for d in draws if d > 0) / 10000
exp_loss = sum(max(-d, 0.0) for d in draws) / 10000
print(f"[Gate 4] P(T > C)={prob_win:.3f} | Expected Loss=${exp_loss:.4f} -> {'SHIP' if p_srm >= 0.001 and ate - 1.96*se > 0 else 'HOLD'}")
```

---

## Interview questions

> [!interview]
> **Walk me through how you analyze an A/B test from raw event logs to a final ship/no-ship recommendation.**  
> First, verify randomization integrity with an **SRM $\chi^2$ test** ($p \ge 0.001$) and pre-experiment AA balance. Second, aggregate to the randomization unit (`user_id`), apply **CUPED** with pre-experiment covariates, and compute the primary ATE, 95% CI, and $p$-value (cross-checking with **bootstrap** if skewed). Third, evaluate **guardrail metrics** using Benjamini-Hochberg FDR, audit segments for **Simpson's Paradox** and whale outliers, and pair the CI with **Bayesian Expected Loss** against the Minimum Practical Effect.

> [!interview]
> **An A/B test shows a statistically significant $+\$0.50$ ARPU lift ($p = 0.02$), but you suspect a few whale users are driving it. How do you verify?**  
> Inspect the top $0.5\%$–$1\%$ of spenders in both arms, re-run the test after **Winsorizing** at the 99.5th percentile, and compute a **user-level bootstrap** confidence interval. If the lift vanishes once 2–3 extreme orders are capped, the result is fragile outlier noise rather than a broad behavioral improvement.

> [!interview]
> **What is Simpson's Paradox in experimentation, and how do you catch it?**  
> Simpson's Paradox occurs when a treatment outperforms control within every subgroup (e.g., Mobile and Desktop), yet appears worse in aggregate because subgroup traffic proportions differ between Control and Treatment. Catch it by computing stratified estimates by key dimensions (device, country, new vs. returning); in a properly randomized 50/50 split, large segment mix differences also point to an underlying SRM or routing bug.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Capstone Experiment Analysis Quiz](/practice/quiz/ml-stat-capstone-experiment-analysis/).

<details>
<summary><strong>1. In an end-to-end experiment review, which check must pass before you trust any metric lift?</strong></summary>

The Sample Ratio Mismatch (SRM) $\chi^2$ test ($p \ge 0.001$) and pre-experiment balance check.
</details>

<details>
<summary><strong>2. Why should you Winsorize or bootstrap skewed revenue metrics before shipping?</strong></summary>

A handful of extreme outlier ("whale") orders can inflate the mean and trigger a false $p < 0.05$ on a standard $t$-test even when typical users saw no change.
</details>

<details>
<summary><strong>3. How can Treatment beat Control in both Mobile and Desktop segments yet lose in the combined total?</strong></summary>

Simpson's Paradox: if Treatment received a much larger share of the lower-converting segment (e.g., Mobile), the weighted aggregate flips direction.
</details>

<details>
<summary><strong>4. Why do we apply Benjamini-Hochberg FDR across multiple guardrail metrics?</strong></summary>

To control the expected proportion of false-positive guardrail alarms when monitoring several safety metrics simultaneously without losing all sensitivity.
</details>

<details>
<summary><strong>5. If an experiment has $p = 0.0001$ on 10 million users for a $+0.01\%$ lift, should you automatically ship?</strong></summary>

No—statistical significance on massive $n$ does not imply practical significance. Compare the 95% CI against the Minimum Practical Effect (MPE) and engineering/maintenance cost.
</details>

<details>
<summary><strong>6. What does pairing a frequentist 95% CI with Bayesian Expected Loss add to a launch review?</strong></summary>

The CI shows the plausible range of effect sizes, while Expected Loss quantifies the average downside risk ($\mathbb{E}[\max(\mu_C - \mu_T, 0)]$) in business units if the decision is wrong.
</details>

## Summary

- **Gated Pipeline:** Always run SRM $\to$ Primary Metric (CUPED/Bootstrap) $\to$ FDR Guardrails $\to$ Segment/Outlier Audit $\to$ Risk/MPE Decision.
- **Protect Against Distortion:** Winsorize or bootstrap heavy-tailed revenue and inspect segment splits to catch Simpson's Paradox.
- **Practical Significance Rules:** A tiny $p$-value on huge traffic is meaningless unless the 95% CI clears the business Minimum Practical Effect and guardrails hold.
- **Track Complete:** You now have the full statistical toolkit—from sampling and CLT through MLE, CIs, hypothesis tests, A/B maths, Bayesian inference, and resampling.

---

[$\leftarrow$ Previous: The Bootstrap and Resampling](../07-the-bootstrap-and-resampling/README.md) | [Track Overview](../README.md) | [Next Track: Unsupervised Learning $\rightarrow$](../../12-unsupervised-learning/README.md)
