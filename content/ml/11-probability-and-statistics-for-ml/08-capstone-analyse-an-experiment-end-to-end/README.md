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

## Your Assignment (Core)

An experiment owner needs a decision memo before shipping. Use the module's synthetic experiment. State the randomization unit, primary metric, minimum practical effect and guardrail thresholds before calculating results.

1. Run the six gates in order and report the evidence for each one.
2. Change the allocation to introduce sample ratio mismatch. Assert that the resulting decision stops at the integrity gate even when the raw treatment mean looks strong.
3. Restore the allocation, then inject a guardrail regression. Explain the launch decision and distinguish the uncertainty interval from the effect size required to justify launch.

Submit a one-page memo and a table of the unchanged and mutated scenarios. Use the walkthrough below to check the calculations.

**Starter and checker:** [Download the 11-experiment exercise](/downloads/ml/11-experiment.zip). Extract it, complete `starter.py`, and run `python check.py`. The checker covers the exercise invariant; use the assignment above for the full project rubric.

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

> **A constructed scenario, not a documented incident.** The company, system, dates, figures and quotes in this section are invented to make the failure concrete. No source backs them, so do not cite them as real. Take the failure mechanism from it, not the numbers.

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
    G5 --> G6{"Gate 6: Decision<br/>CI vs MPE, guardrails, risk"}
    G6 --> Dec["Ship / Iterate / Rollback"]
```

The program in the "Try It Live" section implements these same six gates in the same order, and prints one line per gate.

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

### Gate 5: Bayesian Expected Loss
Approximate the posterior of the effect with a Normal centred on the CUPED estimate, draw from it, and report $P(T > C)$ and the expected loss $\mathbb{E}[\max(\mu_C - \mu_T, 0)]$: the average amount you lose, per user, if you ship and Control was in fact better.

### Gate 6: Final Decision Matrix
Combine the earlier gates. Ship only when every one of them passes; a failed guardrail (Gate 3) means rollback or fix, and anything else means iterate.

| Primary CI (Gate 2) | Guardrails (Gate 3) and robustness (Gate 4) | Expected Loss (Gate 5) | Decision |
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

Run this complete pure-Python analyzer. It runs all six gates, in the order of the diagram, on simulated user-level A/B data: pre-experiment spend for CUPED, a device split for the Simpson check, four simulated guardrail metrics, and a final decision against a Minimum Practical Effect of $0.50 per user. The data are simulated, with a planted true lift of $1.80 per user, so you can see what each gate does.

```python
import math
import random
import statistics

random.seed(2026)
Z95 = 1.96
MPE = 0.50          # minimum practical effect, dollars per user
EPS = 0.05          # largest expected loss we accept, dollars per user
WHALE = None        # set to 5000.0 to plant one whale order in Treatment


def p_two_sided(z):
    return math.erfc(abs(z) / math.sqrt(2.0))


def ci(est, se):
    return est - Z95 * se, est + Z95 * se


def welch(a, b):
    """Difference of means b - a with its standard error."""
    d = statistics.mean(b) - statistics.mean(a)
    se = math.sqrt(statistics.variance(a) / len(a) + statistics.variance(b) / len(b))
    return d, se


def winsorize(values, pct=0.995):
    cap = sorted(values)[int(pct * len(values)) - 1]
    return [min(v, cap) for v in values]


# ---- Simulate 1,500 Control and 1,510 Treatment users -------------------------
n_c, n_t = 1500, 1510
x_c = [max(0.0, random.gauss(40, 12)) for _ in range(n_c)]   # pre-experiment spend
x_t = [max(0.0, random.gauss(40, 12)) for _ in range(n_t)]
y_c = [0.75 * x + random.gauss(0, 10) for x in x_c]            # post spend
y_t = [1.80 + 0.75 * x + random.gauss(0, 10) for x in x_t]     # true lift +$1.80
if WHALE:
    y_t[0] += WHALE
dev_c = ["mobile" if random.random() < 0.6 else "desktop" for _ in range(n_c)]
dev_t = ["mobile" if random.random() < 0.6 else "desktop" for _ in range(n_t)]

# ---- Gate 1: integrity (SRM and pre-experiment balance) -----------------------
tot = n_c + n_t
chi2 = (n_c - tot / 2) ** 2 / (tot / 2) + (n_t - tot / 2) ** 2 / (tot / 2)
p_srm = math.erfc(math.sqrt(chi2 / 2.0))
d_aa, se_aa = welch(x_c, x_t)
p_aa = p_two_sided(d_aa / se_aa)
g1 = p_srm >= 0.001 and p_aa > 0.05
print(f"[Gate 1] SRM chi2={chi2:.3f} p={p_srm:.3f} | pre-spend gap ${d_aa:+.2f} p={p_aa:.3f} -> {'PASS' if g1 else 'FAIL'}")
if not g1:
    raise SystemExit("STOP: debug assignment before reading any metric")

# ---- Gate 2: primary metric, CUPED, checked with a bootstrap -------------------
x_all, y_all = x_c + x_t, y_c + y_t
mx, my = statistics.mean(x_all), statistics.mean(y_all)
theta = sum((x - mx) * (y - my) for x, y in zip(x_all, y_all)) / (tot - 1) / statistics.variance(x_all)
yc_cup = [y - theta * (x - mx) for x, y in zip(x_c, y_c)]
yt_cup = [y - theta * (x - mx) for x, y in zip(x_t, y_t)]
ate, se = welch(yc_cup, yt_cup)
lo, hi = ci(ate, se)
boot = sorted(
    statistics.mean(random.choices(yt_cup, k=n_t)) - statistics.mean(random.choices(yc_cup, k=n_c))
    for _ in range(1000)
)
print(f"[Gate 2] CUPED ATE ${ate:+.2f} | 95% CI [${lo:.2f}, ${hi:.2f}] | p={p_two_sided(ate / se):.1e} | bootstrap CI [${boot[25]:.2f}, ${boot[975]:.2f}]")
g2 = lo > MPE

# ---- Gate 3: guardrails, one-sided "Treatment is worse", Benjamini-Hochberg ----
def rate_p(k_c, k_t):
    pooled = (k_c + k_t) / tot
    se_p = math.sqrt(pooled * (1 - pooled) * (1 / n_c + 1 / n_t))
    return 0.5 * math.erfc(((k_t / n_t - k_c / n_c) / se_p) / math.sqrt(2.0))

lat_c = [random.gauss(220, 40) for _ in range(n_c)]
lat_t = [random.gauss(220, 40) for _ in range(n_t)]
d_lat, se_lat = welch(lat_c, lat_t)
guards = {"latency ms": 0.5 * math.erfc((d_lat / se_lat) / math.sqrt(2.0))}
for name, rate in [("error rate", 0.02), ("refund rate", 0.03), ("unsubscribe", 0.01)]:
    k_c = sum(random.random() < rate for _ in range(n_c))
    k_t = sum(random.random() < rate for _ in range(n_t))
    guards[name] = rate_p(k_c, k_t)
order = sorted(guards, key=guards.get)
m, q = len(order), 0.05
k_max = max([k for k, name in enumerate(order, 1) if guards[name] <= k / m * q], default=0)
flagged = order[:k_max]
print("[Gate 3] guardrail p (harm): " + ", ".join(f"{n}={guards[n]:.3f}" for n in order)
      + f" | BH q={q}: regressions={flagged or 'none'} -> {'FAIL' if flagged else 'PASS'}")
g3 = not flagged

# ---- Gate 4: robustness, Winsorized whales and segments (Simpson check) --------
w_ate, w_se = welch(winsorize(yc_cup), winsorize(yt_cup))
w_lo, w_hi = ci(w_ate, w_se)
segs = {}
for s in ("mobile", "desktop"):
    a = [y for y, d in zip(yc_cup, dev_c) if d == s]
    b = [y for y, d in zip(yt_cup, dev_t) if d == s]
    segs[s] = welch(a, b)[0]
mix_c = dev_c.count("mobile") / n_c
mix_t = dev_t.count("mobile") / n_t
stable = abs(ate - w_ate) < 0.25 * abs(ate)   # capping whales moves the estimate by < 25%
print(f"[Gate 4] Winsorized (99.5th) ATE ${w_ate:+.2f} CI [${w_lo:.2f}, ${w_hi:.2f}] stable={stable} | "
      f"mobile ${segs['mobile']:+.2f}, desktop ${segs['desktop']:+.2f} | mobile share C={mix_c:.3f} T={mix_t:.3f}")
g4 = stable and w_lo > MPE and min(segs.values()) > 0 and abs(mix_c - mix_t) < 0.03

# ---- Gate 5: Bayesian risk (Normal posterior approximation) --------------------
draws = [random.gauss(ate, se) for _ in range(10000)]
prob_win = sum(d > 0 for d in draws) / len(draws)
exp_loss = sum(max(-d, 0.0) for d in draws) / len(draws)
g5 = exp_loss < EPS
print(f"[Gate 5] P(T > C)={prob_win:.3f} | Expected Loss=${exp_loss:.4f} (limit ${EPS})")

# ---- Gate 6: decision ------------------------------------------------------------
gates = {"G1": g1, "G2 CI above MPE": g2, "G3 guardrails": g3, "G4 robust": g4, "G5 risk": g5}
if not g3:
    decision = "ROLLBACK / fix the regression"
elif all(gates.values()):
    decision = "SHIP"
else:
    decision = "ITERATE (more power or a fix)"
print(f"[Gate 6] MPE=${MPE} | " + ", ".join(f"{k}={'ok' if v else 'NO'}" for k, v in gates.items()) + f" -> {decision}")
```

Output (Python 3.12, fixed seed 2026; the program uses only the standard library):

```text
[Gate 1] SRM chi2=0.033 p=0.855 | pre-spend gap $-0.28 p=0.517 -> PASS
[Gate 2] CUPED ATE $+2.61 | 95% CI [$1.89, $3.33] | p=1.2e-12 | bootstrap CI [$1.86, $3.35]
[Gate 3] guardrail p (harm): refund rate=0.047, unsubscribe=0.306, error rate=0.403, latency ms=0.836 | BH q=0.05: regressions=none -> PASS
[Gate 4] Winsorized (99.5th) ATE $+2.61 CI [$1.89, $3.33] stable=True | mobile $+2.52, desktop $+2.75 | mobile share C=0.596 T=0.601
[Gate 5] P(T > C)=1.000 | Expected Loss=$0.0000 (limit $0.05)
[Gate 6] MPE=$0.5 | G1=ok, G2 CI above MPE=ok, G3 guardrails=ok, G4 robust=ok, G5 risk=ok -> SHIP
```

Three things to notice:
- The CUPED interval in this one run misses the planted $1.80 by a little. A 95% interval does that about one time in twenty; the bootstrap interval agrees with it, so the interval is a fair description of this sample.
- The refund-rate guardrail has a raw $p = 0.047$, below 0.05, yet Benjamini-Hochberg does not flag it: with four guardrails the smallest $p$-value must be at most $\frac{1}{4} \cdot 0.05 = 0.0125$. This is the multiplicity control doing its job.
- Change `WHALE = None` to `WHALE = 5000.0` to plant one $5,000 order in Treatment and run it again. The raw interval jumps to $[-0.55, 12.52]$ with $p = 0.073$, Gate 4 reports `stable=False` because capping the order moves the estimate from $+5.99$ to $+2.70$, and Gate 6 prints `ITERATE (more power or a fix)` instead of `SHIP`.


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

[$\leftarrow$ Previous: The Bootstrap and Resampling](../07-the-bootstrap-and-resampling/README.md) | [Track Overview](../README.md) | [Next Track: Optimisation for ML $\rightarrow$](../../12-optimisation-for-ml/README.md)
