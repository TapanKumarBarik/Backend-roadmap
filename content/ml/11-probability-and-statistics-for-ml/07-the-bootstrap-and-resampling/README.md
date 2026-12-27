# Module 07: The Bootstrap and Resampling: Uncertainty Without Closed-Form Formulas

<!-- hero: hld -->
**Track 11: Probability & Statistics for ML · Lesson 8 of 9** · Prerequisites: [Module 01: The Law of Large Numbers and the Central Limit Theorem](../01-the-law-of-large-numbers-and-the-central-limit-theorem/README.md) and [Module 03: Confidence Intervals](../03-confidence-intervals/README.md)

> [!sixty]
> 1. **The bootstrap treats your sample as a stand-in for the population.** Resampling $n$ items **with replacement** $B$ times (e.g., $B = 2{,}000$) directly approximates the sampling distribution of *any* statistic—medians, p99 latencies, F1 scores, or AUCs.
> 2. **Every bootstrap sample omits ~36.8% of original rows.** Because $(1 - 1/n)^n \to e^{-1} \approx 0.368$, ~63.2% of unique rows appear in each resample (the basis of Random Forest out-of-bag error).
> 3. **Clustered data requires cluster/block bootstrap.** Resampling individual clicks instead of users destroys within-user correlation and underestimates uncertainty just like naive $SE$ formulas.
> 4. **Permutation tests answer $H_0$ exactly without normality.** Shuffling treatment labels $B$ times simulates the exact null distribution for any test statistic.
> 5. **Bootstrap fails for extreme order statistics and tiny $n$.** It cannot reconstruct the distribution of $\max(X)$ (the sample maximum is a hard ceiling) or fix a biased, non-representative sample.

> **Estimated Reading Time:** 45 minutes  
> **Target Audience:** ML Engineers and Data Scientists computing confidence intervals for non-linear metrics (AUC, F1, p95 latency, medians, ratios) and running distribution-free permutation tests

> [!TIP]
> **The Golden Rule of Resampling:** **Resample at the exact unit of independence (users, clusters, or time blocks), never blindly row-by-row—and remember that the bootstrap mimics sampling noise, not selection bias.**

## Roadmap

Analytic standard error formulas exist for means and proportions, but what is the 95% confidence interval of a model's ROC-AUC, a p99 API latency, a median revenue, or a precision-at-K metric? Closed-form formulas either do not exist or rely on fragile asymptotic assumptions. Resampling methods—the **bootstrap** and **permutation tests**—solve this by trading a few milliseconds of CPU for exact empirical uncertainty.

After this lecture you will be able to:
- Implement the non-parametric bootstrap ($B \ge 1{,}000$) and compute standard error, percentile, and basic/pivotal intervals.
- Derive the $1 - e^{-1} \approx 63.2\%$ unique-row inclusion probability and connect it to out-of-bag (OOB) validation.
- Choose between row-level, **cluster (user-level)**, and **moving-block** bootstrap for correlated and time-series data.
- Run exact **permutation tests** for two-sample comparisons and identify where the bootstrap fails (sample maxima, heavy tails without finite variance, tiny $n$).

> [!key]
> The bootstrap approximates the sampling distribution of any statistic $\hat{\theta}$ by resampling $n$ independent units *with replacement* from the empirical distribution $\hat{F}_n$, while permutation tests approximate the null distribution by shuffling group labels *without replacement*.

<!-- play: ml-ab-power-lab -->

---

## Why This Matters

In 2022, a search-ranking team evaluated a new dense-retrieval model on $10{,}000$ user queries. The offline metric was **NDCG@10** and **p95 query latency**, and the product team wanted 95% confidence intervals before an expensive online A/B test.

An engineer ran a naive row-level bootstrap on the $45{,}000$ query-impression logs and reported $\text{NDCG@10} = 0.742 \pm 0.002$ over baseline $0.736 \pm 0.002$—concluding a clear win. When the model launched online, NDCG barely moved ($+0.001, p = 0.41$).

Why did the offline bootstrap lie?
1. **Clustered Rows:** The $45{,}000$ rows came from only $3{,}200$ unique users averaging $14$ queries each. Resampling individual query rows treated correlated queries from the same user as independent, shrinking the bootstrap CI by $\sim 3\times$!
2. **Paired Comparison Ignored:** Baseline and candidate models were evaluated on the *exact same* queries, so computing separate CIs missed the huge positive covariance across queries.

Switching to a **paired user-level cluster bootstrap** (resampling the $3{,}200$ `user_id`s with replacement and taking $\text{NDCG}_{\text{new}} - \text{NDCG}_{\text{base}}$ on each resample) immediately gave $[-0.003, +0.009]$—accurately warning the team that the offline gain was indistinguishable from noise.

---

## 1. Architectural & Theoretical Foundations

The **plug-in principle** says: if $F$ is the unknown population distribution, our best non-parametric estimate of $F$ is the **empirical distribution $\hat{F}_n$**, which places probability $1/n$ on each observed unit $x_1, \dots, x_n$.

> [!model]
> Think of the bootstrap as **putting your $n$ observed users in a hat, drawing one out, writing down its value, and putting it back**—repeating $n$ times to build one synthetic dataset of size $n$. Doing this $B = 2{,}000$ times shows how much your metric wobbles across plausible alternate samples.

```mermaid
flowchart TD
    Data["Observed Sample (n independent units)"] -->|"Draw n units WITH replacement<br/>(Repeat B = 2,000 times)"| Boot["B Bootstrap Samples"]
    Boot --> Stat["Compute metric theta_b*<br/>(median, AUC, p95, ratio)"]
    Stat --> CI["Percentile CI:<br/>[2.5th, 97.5th] of theta_b*"]

    Data2["Two Groups (n_C, n_T)"] -->|"Shuffle group labels WITHOUT replacement<br/>(Repeat B = 2,000 times)"| Perm["B Permuted Splits"]
    Perm --> PVal["p-value = fraction with<br/>|diff_b*| >= |diff_obs|"]
```

### The $63.2\%$ Unique-Row Derivation

In a bootstrap sample of size $n$ drawn with replacement from $n$ distinct items, the probability that a specific item $i$ is *never* picked in $n$ draws is:

$$P(\text{item } i \text{ omitted}) = \left(1 - \frac{1}{n}\right)^n \xrightarrow{n \to \infty} e^{-1} \approx 0.3679$$

Therefore, each bootstrap resample contains roughly $1 - e^{-1} \approx 63.21\%$ unique original items, leaving $36.8\%$ out-of-bag (OOB).

---

## 2. Bootstrap Intervals: Percentile vs. Basic vs. BCa

Let $\theta^*_{(1)} \le \theta^*_{(2)} \le \dots \le \theta^*_{(B)}$ be the sorted bootstrap replicates and $\hat{\theta}$ be the original sample estimate:

| Method | Formula for $(1 - \alpha)$ CI | When to Use |
| :--- | :--- | :--- |
| **Normal Bootstrap** | $\hat{\theta} \pm z_{1-\alpha/2}\,SE_{\text{boot}}$ | Symmetric, unbiased sampling distributions |
| **Percentile Bootstrap** | $\left[\theta^*_{(\alpha/2)},\; \theta^*_{(1-\alpha/2)}\right]$ | Skewed statistics (medians, ratios, AUC); transformation-invariant |
| **Basic (Pivotal) Bootstrap** | $\left[2\hat{\theta} - \theta^*_{(1-\alpha/2)},\; 2\hat{\theta} - \theta^*_{(\alpha/2)}\right]$ | Reflects asymmetry around $\hat{\theta}$ when bias is small |
| **BCa (Bias-Corrected & Accelerated)** | Adjusts quantile indices for median bias and skewness | Gold standard for small $n$ or skewed metrics |

---

## 3. Resampling Correlated Data & Permutation Tests

### Cluster Bootstrap & Block Bootstrap
- **User/Cluster Correlation:** Resample **whole users** (all events belonging to `user_id`), not individual events.
- **Time-Series Autocorrelation:** Resample contiguous **blocks of length $L$** (moving-block bootstrap) so short-range temporal dependence inside each block is preserved.

### Bootstrap vs. Permutation Test

| Dimension | Bootstrap | Permutation Test |
| :--- | :--- | :--- |
| **Sampling mechanism** | **With replacement** from each sample | **Without replacement** (shuffles group labels) |
| **Primary goal** | Confidence intervals & standard errors | Exact $p$-value under $H_0$ (exchangeability) |
| **Assumes $H_0$?** | No — estimates actual sampling spread | Yes — assumes distributions are identical under $H_0$ |

> [!pitfall]
> **Bootstrapping the Sample Maximum (or Minimum):** If $X_1, \dots, X_n \sim \text{Uniform}(0, \theta)$, the true maximum $\theta$ can *never* appear in a bootstrap resample because resampling only repeats values $\le \max(X_i)$. In fact, $P(\max(X^*) = \max(X)) \approx 1 - e^{-1} = 63.2\%$, collapsing the bootstrap distribution onto a point mass and breaking coverage completely!

---

> [!cheatsheet] The Bootstrap & Resampling — Master Cheat Sheet
> ### 1. Key Numbers & Formulas
> - **Inclusion Probability:** $1 - (1 - 1/n)^n \to 1 - e^{-1} \approx 63.2\%$ unique rows per bootstrap sample.
> - **Bootstrap SE:** $SE_{\text{boot}} = \sqrt{\frac{1}{B-1}\sum_{b=1}^B (\theta^*_b - \bar{\theta}^*)^2}$ ($B \ge 1{,}000$ for CIs).
> - **Permutation $p$-value:** $p = \frac{1 + \sum_{b=1}^B \mathbb{I}(|T^*_b| \ge |T_{\text{obs}}|)}{B + 1}$ (adding $+1$ avoids zero $p$-values).
>
> ### 2. Choosing the Right Resampling Scheme
> - **i.i.d. rows:** Standard row-level bootstrap.
> - **Repeated measures per user:** **Cluster bootstrap** on `user_id`.
> - **Paired A/B evaluation on same queries:** **Paired bootstrap** on the difference $\theta_B - \theta_A$.
> - **Autocorrelated time series:** **Block bootstrap**.
>
> ### 3. Resampling Safety Checklist
> - [ ] Resample at the true unit of independence (`user_id`, not `click_id`)
> - [ ] Use $B \ge 2{,}000$ replicates for stable 95% tail quantiles
> - [ ] Never bootstrap extreme order statistics ($\max$, $\min$) or tiny $n < 15$ without checks

---

### Try It Live (Browser Python)

Run this pure-Python implementation of (1) a bootstrap 95% CI for **p95 latency** (no closed-form formula needed), (2) the $63.2\%$ unique-row verification, and (3) a two-sample **permutation test**:

```python
import math
import random

random.seed(42)

# Synthetic right-skewed API latencies (ms) for Baseline vs Optimized
lat_base = [20 + (-30 * math.log(1 - random.random())) for _ in range(120)]
lat_opt  = [18 + (-22 * math.log(1 - random.random())) for _ in range(120)]

def percentile(xs, q):
    s = sorted(xs)
    idx = min(len(s) - 1, max(0, int(q * (len(s) - 1))))
    return s[idx]

# 1. Bootstrap 95% CI for difference in p95 latency (opt - base)
B = 2000
n_b, n_o = len(lat_base), len(lat_opt)
obs_diff = percentile(lat_opt, 0.95) - percentile(lat_base, 0.95)

boot_diffs = []
unique_fracs = []
for _ in range(B):
    idx_b = [random.randrange(n_b) for _ in range(n_b)]
    idx_o = [random.randrange(n_o) for _ in range(n_o)]
    unique_fracs.append(len(set(idx_b)) / n_b)
    sb = [lat_base[i] for i in idx_b]
    so = [lat_opt[i] for i in idx_o]
    boot_diffs.append(percentile(so, 0.95) - percentile(sb, 0.95))

boot_diffs.sort()
ci_lo, ci_hi = boot_diffs[int(0.025 * B)], boot_diffs[int(0.975 * B)]
print(f"Observed p95 diff (opt - base): {obs_diff:+.2f} ms")
print(f"Bootstrap 95% Percentile CI:    [{ci_lo:+.2f}, {ci_hi:+.2f}] ms")
print(f"Avg unique rows per resample:   {sum(unique_fracs)/B:.3f} (theory 1-1/e = {1-1/math.e:.3f})")

# 2. Exact-style Permutation Test for difference in p95
combined = lat_base + lat_opt
extreme = 0
for _ in range(B):
    shuffled = combined[:]
    random.shuffle(shuffled)
    d = percentile(shuffled[n_b:], 0.95) - percentile(shuffled[:n_b], 0.95)
    if abs(d) >= abs(obs_diff):
        extreme += 1

p_perm = (1 + extreme) / (B + 1)
print(f"Permutation two-sided p-value:  {p_perm:.4f}")
```

---

## Interview questions

> [!interview]
> **Why does each bootstrap sample contain roughly 63.2% of the original unique rows, and where else does this appear in ML?**  
> Each draw picks a specific row with probability $1/n$ and misses it with probability $1 - 1/n$. Across $n$ independent draws with replacement, the probability of never being picked is $(1 - 1/n)^n \to e^{-1} \approx 36.8\%$, so $\approx 63.2\%$ of unique rows appear. This is the exact mechanism behind **Random Forest bagging** and **out-of-bag (OOB) validation**, where each tree is evaluated on the ~36.8% of rows it never saw.

> [!interview]
> **When does the non-parametric bootstrap fail?**  
> It fails in four main cases: (1) **extreme order statistics** like $\max(X)$ or $\min(X)$, where the sample max acts as a hard ceiling; (2) **correlated or clustered data** (e.g., multiple events per user or time series) if resampled row-by-row instead of by user/block; (3) **infinite-variance heavy tails** (e.g., Cauchy); and (4) **biased samples**—bootstrapping a biased sample only reproduces the bias.

> [!interview]
> **How do you choose between a bootstrap confidence interval and a permutation test?**  
> Use the **bootstrap** (resampling *with* replacement) when you want a standard error or confidence interval for an estimate (e.g., 95% CI of AUC, median, or p95 latency). Use a **permutation test** (shuffling labels *without* replacement) when you want a distribution-free $p$-value testing a sharp null hypothesis of no difference between groups.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Bootstrap & Resampling Quiz](/practice/quiz/ml-stat-bootstrap-and-resampling/).

<details>
<summary><strong>1. Approximately what percentage of original rows are left out (out-of-bag) in a single bootstrap sample of size $n$?</strong></summary>

$\approx 36.8\%$ ($e^{-1}$), because $(1 - 1/n)^n \to e^{-1}$ as $n \to \infty$.
</details>

<details>
<summary><strong>2. If you have 500 users with 20 pageviews each (10,000 rows), how should you bootstrap a user-level metric?</strong></summary>

Use a **cluster bootstrap**: resample the $500$ `user_id`s with replacement and include all 20 pageviews for each selected user.
</details>

<details>
<summary><strong>3. Why is the bootstrap unreliable for estimating the sampling distribution of the sample maximum $\max(X_1, \dots, X_n)$?</strong></summary>

Because resampling with replacement can never produce a value larger than the observed sample maximum, creating a point mass at $\max(X)$ with ~63.2% probability.
</details>

<details>
<summary><strong>4. What is the key operational difference between a bootstrap sample and a permutation resample?</strong></summary>

Bootstrap samples draw **with replacement** (preserving group sizes separately), whereas permutation tests shuffle labels **without replacement** across the pooled data under $H_0$.
</details>

<details>
<summary><strong>5. Why do we compute a permutation $p$-value as $(1 + \text{extreme}) / (B + 1)$ instead of $\text{extreme} / B$?</strong></summary>

Adding $+1$ to numerator and denominator includes the observed data itself as one valid permutation, preventing impossible $p = 0$ outputs and preserving exact Type I error control.
</details>

<details>
<summary><strong>6. Does bootstrapping a biased convenience sample of 1,000 rows remove the selection bias?</strong></summary>

No. The bootstrap resamples from the empirical distribution $\hat{F}_n$ of the sample you collected; it measures sampling variance, not selection or coverage bias.
</details>

## Summary

- **Empirical Plug-In Power:** Bootstrapping resamples $n$ units with replacement $B$ times to estimate SEs and CIs for any metric (medians, p95, AUC) without closed-form formulas.
- **63.2% Inclusion:** Every bootstrap sample contains ~63.2% unique rows, leaving ~36.8% out-of-bag.
- **Respect Dependence:** Use cluster bootstrap for multi-event user logs, paired bootstrap for shared evaluation sets, and block bootstrap for time series.
- **Permutation for $H_0$:** Shuffle group labels without replacement for exact, distribution-free hypothesis tests.

---

[$\leftarrow$ Previous: Bayesian Inference: Priors and Posteriors](../06-bayesian-inference-priors-and-posteriors/README.md) | [Track Overview](../README.md) | [Next: Capstone: Analyse an Experiment End to End $\rightarrow$](../08-capstone-analyse-an-experiment-end-to-end/README.md)
