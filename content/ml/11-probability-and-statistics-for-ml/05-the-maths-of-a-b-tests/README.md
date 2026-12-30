# Module 05: The Maths of A/B Tests: Sample Size, Variance Reduction, and Sequential Guardrails

<!-- hero: hld -->
**Track 11: Probability & Statistics for ML · Lesson 6 of 9** · Prerequisites: [Module 03: Confidence Intervals](../03-confidence-intervals/README.md) and [Module 04: Hypothesis Testing, P-Values and Power](../04-hypothesis-testing-p-values-and-power/README.md)

> [!sixty]
> 1. **Sample size scales with $1/\delta^2$.** Halving the Minimum Detectable Effect (MDE) requires $4\times$ as many users per variant; for proportions, $n \approx \frac{2(z_{1-\alpha/2} + z_{1-\beta})^2 p(1-p)}{\delta^2}$.
> 2. **SRM (Sample Ratio Mismatch) invalidates everything.** A 50/50 split returning 50.4%/49.6% on 100k users has $\chi^2 \approx 6.4$ ($p < 0.012$)—indicating broken randomization, bot filtering bias, or logging loss.
> 3. **CUPED cuts variance without adding users.** Subtracting $\theta(X_i - \bar{X})$ using pre-experiment covariate $X_i$ reduces variance by $(1 - \rho^2)$, equivalent to $1/(1-\rho^2)\times$ more traffic.
> 4. **Peeking requires sequential boundaries, not fixed $z=1.96$.** O'Brien-Fleming alpha-spending or Always-Valid $p$-values (mSPRT) let teams monitor continuously without inflating Type I error.
> 5. **Ratio metrics break naive user-level variance.** Metrics like CTR ($\text{clicks}/\text{views}$) or revenue per session require the **Delta Method** because numerator and denominator are correlated within users.

> **Estimated Reading Time:** 45 minutes  
> **Target Audience:** ML Engineers, Experimentation Platform Engineers, and Product Data Scientists designing, powering, and shipping online controlled experiments

> [!TIP]
> **The Golden Rule of A/B Testing:** **Never read an A/B test until you have verified the Sample Ratio Mismatch (SRM) check, pre-registered the primary metric and MDE, and accounted for unit-of-randomization correlation.** A fast $p$-value from a broken split or a peeking dashboard is worse than no experiment at all.

## Roadmap

Online A/B testing is the gold standard for causal inference in ML systems—whether you are rolling out a new ranking model, a checkout UI, or a pricing policy. Yet in production, naive $z$-tests routinely fail due to underpowered designs, correlated ratio metrics, silent traffic-assignment bugs, and daily dashboard peeking.

After this lecture you will be able to:
- Derive and compute exact sample sizes for two-sample proportion and continuous A/B tests given MDE, $\alpha$, and power.
- Diagnose Sample Ratio Mismatch (SRM) using a $\chi^2$ goodness-of-fit test before trusting any metric.
- Apply CUPED (Controlled-experiment Using Pre-Experiment Data) to slash variance by $(1 - \rho^2)$ and use the Delta Method for ratio metrics.
- Replace ad-hoc peeking with O'Brien-Fleming group-sequential boundaries or Always-Valid sequential tests.

> [!key]
> Reliable A/B testing combines pre-experiment power calculation ($n \propto \sigma^2 / \delta^2$), randomization integrity checks (SRM $\chi^2$ test), variance reduction (CUPED), and valid sequential boundaries.

<!-- play: ml-ab-power-lab -->

---

## Why This Matters

> **A constructed scenario, not a documented incident.** The company, system, dates, figures and quotes in this section are invented to make the failure concrete. No source backs them, so do not cite them as real. Take the failure mechanism from it, not the numbers.

In 2021, an e-commerce ranking team launched an A/B test for a new neural reranker expecting a $+0.5\%$ relative lift in checkout conversion (from $4.00\%$ to $4.02\%$). On Day 3, the experimentation dashboard flashed $p = 0.028$ in favor of the new model. Eager to hit quarterly OKRs, the team shipped the model to $100\%$ of traffic.

Two weeks later, finance noticed checkout revenue had actually *dropped* by $0.8\%$. A post-mortem uncovered three compounding statistical errors:
1. **Severe Underpowering:** Detecting a $0.02$ percentage-point absolute lift ($4.00\% \to 4.02\%$) at $80\%$ power required **3.01 million users per variant**—over $60\times$ the $48{,}000$ users collected by Day 3. The early $p = 0.028$ was pure noise amplified by the significance filter.
2. **Unchecked Sample Ratio Mismatch (SRM):** The new neural reranker had a $120\text{ ms}$ p99 timeout bug on older Android devices, causing $1.1\%$ of treatment sessions to abort before the exposure event fired. Treatment had $49.45\%$ of logged users instead of $50.00\%$ ($\chi^2 = 11.6, p = 0.0007$)—selectively dropping low-intent mobile users and artificially inflating treatment conversion!
3. **Daily Peeking:** Checking the dashboard every morning inflated the true false-positive rate well above $5\%$.

```
+---------------------------------------------------------------------------------------------------+
|                           A/B TEST PRODUCTION FAILURE TIMELINE                                    |
|                                                                                                   |
|  Day 0: Neural reranker launched at 50/50 split; no MDE power calculation or SRM alert enabled.  |
|  Day 1-2: p99 latency spike drops 1.1% of treatment exposure logs on slow Android devices.       |
|  Day 3: Dashboard shows +4.2% lift (p = 0.028) on 48k users; team peeks, declares win, ships.    |
|  Day 17: Holdout reconciliation shows -0.8% revenue; SRM chi-square post-mortem reveals p=0.0007.|
+---------------------------------------------------------------------------------------------------+
```

Mastering the mathematics of A/B testing prevents shipping illusory wins and catches instrumentation bugs before they corrupt product decisions.

---

## 1. Architectural & Theoretical Foundations

Every A/B test estimates the **Average Treatment Effect (ATE)** $\delta = \mu_T - \mu_C$ by randomly assigning independent randomization units (typically `user_id`) to Control ($C$) or Treatment ($T$).

> [!model]
> Think of an A/B test as **a precision balance scale**: *randomization* ensures both pans start with identical weights on average, *sample size* determines how fine the scale's resolution (MDE) is, *CUPED* removes known background weight from each user before weighing, and *SRM* checks whether someone secretly dropped pebbles off one pan.

```mermaid
flowchart LR
    U["Users (user_id)"] -->|"Hash(user_id, salt) mod 100"| Split{"50 / 50 Split"}
    Split -->|"Control (50%)"| C["Control Experience"]
    Split -->|"Treatment (50%)"| T["Treatment Experience"]
    C --> SRM{"SRM Check<br/>chi-square p > 0.001?"}
    T --> SRM
    SRM -->|"Fail"| Debug["HALT: Fix logging/redirect bug"]
    SRM -->|"Pass"| Est["CUPED + Delta Method / Sequential Test"]
```

---

## 2. Sample Size & Minimum Detectable Effect (MDE)

Suppose we test $H_0: \mu_T - \mu_C = 0$ against $H_1: \mu_T - \mu_C = \delta$ with two-sided significance level $\alpha$ and power $1 - \beta$ under equal allocation ($n_C = n_T = n$).

### Hand-Worked Derivation

Under $H_0$, the difference in sample means $\hat{\delta} = \bar{X}_T - \bar{X}_C$ has variance $\text{Var}(\hat{\delta}) = \frac{\sigma_T^2 + \sigma_C^2}{n} \approx \frac{2\sigma^2}{n}$, so $SE = \sqrt{\frac{2\sigma^2}{n}}$.

To reject $H_0$ at level $\alpha$, we need $|\hat{\delta}| > z_{1-\alpha/2} \cdot SE$. For power $1 - \beta$ when the true effect is $\delta > 0$, the rejection threshold must sit $z_{1-\beta} \cdot SE$ below $\delta$:

$$\delta - z_{1-\beta} \cdot SE = z_{1-\alpha/2} \cdot SE \implies \delta = (z_{1-\alpha/2} + z_{1-\beta}) \sqrt{\frac{2\sigma^2}{n}}$$

Solving for $n$ per variant:

$$n = \frac{2 \sigma^2 \left(z_{1-\alpha/2} + z_{1-\beta}\right)^2}{\delta^2}$$

For a **conversion rate** (Bernoulli metric with baseline rate $p$ and variance $\sigma^2 \approx p(1-p)$ for small $\delta$), using $\alpha = 0.05$ ($z_{0.975} \approx 1.96$) and $80\%$ power ($z_{0.80} \approx 0.8416$), $(1.96 + 0.8416)^2 \approx 7.849$, giving the classic rule of thumb:

$$n \approx \frac{16 \cdot p(1 - p)}{\delta^2} \quad \text{per variant}$$

### Numerical Walkthrough

Suppose baseline conversion is $p = 0.05$ ($5\%$) and we want to detect a $+0.5$ percentage-point absolute lift ($\delta = 0.005$, a $10\%$ relative lift) at $\alpha = 0.05, 1-\beta = 0.80$:
- Using the exact formula: $n = \frac{2 \times 0.05 \times 0.95 \times 7.849}{0.005^2} = \frac{0.745655}{0.000025} \approx 29{,}826$ users per variant ($\approx 59{,}652$ total).
- Using the $16\sigma^2/\delta^2$ rule of thumb: $n \approx \frac{16 \times 0.0475}{0.000025} = 30{,}400$ per variant.
- If we cut the MDE in half to $\delta = 0.0025$, $n$ jumps $4\times$ to $\approx 119{,}305$ per variant!

| Baseline Rate $p$ | Absolute MDE $\delta$ | Relative Lift | Users per Variant ($80\%$ power, $\alpha=0.05$) |
| :--- | :--- | :--- | :--- |
| $5\%$ | $1.0\text{ pp}$ ($0.010$) | $+20\%$ | $7{,}457$ |
| $5\%$ | $0.5\text{ pp}$ ($0.005$) | $+10\%$ | $29{,}826$ |
| $5\%$ | $0.25\text{ pp}$ ($0.0025$) | $+5\%$ | $119{,}305$ |
| $20\%$ | $0.5\text{ pp}$ ($0.005$) | $+2.5\%$ | $100{,}467$ |

---

## 3. Sample Ratio Mismatch (SRM): The First Gate

Before looking at any conversion or revenue number, test whether the observed counts $(n_C, n_T)$ match the intended split $(q_C, q_T)$ (e.g., $0.5, 0.5$) using Pearson's $\chi^2$ goodness-of-fit test with $1$ degree of freedom:

$$\chi^2 = \frac{(n_C - E_C)^2}{E_C} + \frac{(n_T - E_T)^2}{E_T}, \quad E_C = q_C (n_C + n_T),\; E_T = q_T (n_C + n_T)$$

For a $50/50$ split, this simplifies to $\chi^2 = \frac{(n_T - n_C)^2}{n_C + n_T}$. Production platforms typically trigger a hard SRM alert when $p < 0.001$ ($\chi^2 > 10.83$).

> [!pitfall]
> **Ignoring a "Tiny" 0.4% Split Imbalance:** On $N = 200{,}000$ users, observing $100{,}400$ vs. $99{,}600$ looks harmless ($50.2\%$ vs. $49.8\%$), yet $\chi^2 = \frac{800^2}{200{,}000} = 3.2$. On $N = 1{,}000{,}000$ users, a $50.2\% / 49.8\%$ split gives $\chi^2 = 16.0$ ($p = 0.000063$)—almost certainly caused by asymmetric bot filtering, redirect latency, or post-assignment filtering!

---

## 4. Variance Reduction with CUPED & Ratio Metrics via Delta Method

### CUPED (Controlled-experiment Using Pre-Experiment Data)

If each user has a pre-experiment covariate $X_i$ (e.g., their spend in the 14 days *before* the experiment, which cannot be affected by the treatment), define the adjusted outcome:

$$Y_i^{\text{CUPED}} = Y_i - \theta (X_i - \bar{X})$$

Because randomization guarantees $\mathbb{E}[X_T] = \mathbb{E}[X_C]$, the difference in means $\bar{Y}_T^{\text{CUPED}} - \bar{Y}_C^{\text{CUPED}}$ remains **strictly unbiased** for $\delta$. Minimizing $\text{Var}(Y - \theta X)$ yields the optimal slope:

$$\theta^* = \frac{\text{Cov}(Y, X)}{\text{Var}(X)}, \quad \text{Var}(Y^{\text{CUPED}}) = \text{Var}(Y)\left(1 - \rho_{X,Y}^2\right)$$

If pre-experiment spend correlates with experiment spend at $\rho = 0.7$, CUPED cuts variance by $1 - 0.7^2 = 51\%$—equivalent to **doubling your traffic for free**!

### Ratio Metrics and the Delta Method

Many ML metrics are ratios of user-level sums: Click-Through Rate $\hat{R} = \frac{\bar{C}}{\bar{V}}$ (clicks per view) or Revenue per Session. You **cannot** treat individual clicks as independent because one user generates many views. Instead, aggregate $(C_i, V_i)$ per user $i = 1, \dots, n$ and apply a first-order Taylor expansion (the **Delta Method**):

$$\text{Var}\left(\frac{\bar{C}}{\bar{V}}\right) \approx \frac{1}{n\,\bar{V}^2} \left( \text{Var}(C) - 2\hat{R}\,\text{Cov}(C, V) + \hat{R}^2\,\text{Var}(V) \right)$$

Notice the $-2\hat{R}\,\text{Cov}(C, V)$ term: if heavy users have both more views and proportionally more clicks, ignoring covariance overstates or understates the true standard error.

---

## 5. Sequential Testing vs. Peeking

Checking a fixed-horizon test ($|Z| > 1.96$) at $K$ interim points inflates Type I error. Two principled solutions exist:

| Method | Mechanism | Trade-off |
| :--- | :--- | :--- |
| **Group Sequential (O'Brien-Fleming)** | Spend $\alpha$ conservatively early (e.g., $|Z| > 4.33$ at 20% data, $2.96$ at 40%, $\dots$, $2.04$ at 100%) | Keeps final threshold near $1.96$; requires pre-planned look schedule |
| **Always-Valid $p$-Values (mSPRT)** | Mixture Sequential Probability Ratio Test computes confidence sequences valid at *every* sample $n$ | Allows continuous peeking anytime; slightly wider intervals than fixed-horizon |

---

> [!cheatsheet] The Maths of A/B Tests — Master Cheat Sheet
> ### 1. Power & Sample Size
> - **Per-variant $n$:** $n = \frac{2\sigma^2 (z_{1-\alpha/2} + z_{1-\beta})^2}{\delta^2}$; rule of thumb for $\alpha=0.05, 80\%$ power: $n \approx \frac{16\sigma^2}{\delta^2}$.
> - **Scaling Law:** Halving MDE $\delta$ multiplies required $n$ by $4\times$.
>
> ### 2. Integrity, Variance Reduction & Ratio Metrics
> - **SRM Check:** $\chi^2 = \sum \frac{(O_k - E_k)^2}{E_k}$; halt if $p < 0.001$.
> - **CUPED:** $Y_i' = Y_i - \theta(X_i - \bar{X})$ with $\theta = \frac{\text{Cov}(Y, X)}{\text{Var}(X)}$ shrinks variance by $(1 - \rho^2)$.
> - **Delta Method (Ratio $\bar{C}/\bar{V}$):** $\text{Var}(\hat{R}) \approx \frac{1}{n\bar{V}^2}(\text{Var}(C) - 2\hat{R}\text{Cov}(C,V) + \hat{R}^2\text{Var}(V))$.
>
> ### 3. Pre-Launch Experiment Checklist
> - [ ] Lock unit of randomization (`user_id`), primary metric, MDE, and runtime before launch
> - [ ] Run SRM $\chi^2$ check before inspecting any treatment effect
> - [ ] Apply CUPED using pre-experiment covariates only (never post-assignment variables)
> - [ ] Use Delta Method or cluster-robust SEs for per-session/per-impression ratios

---

### Try It Live (Browser Python)

Run this pure-Python A/B toolkit to compute required sample size, run an SRM $\chi^2$ check, and measure CUPED variance reduction on synthetic user data:

```python
import math
import random
import statistics

random.seed(2026)

# 1. Sample size for proportion A/B test (alpha=0.05, power=0.80)
def sample_size_prop(p, mde, z_alpha=1.96, z_beta=0.8416):
    return math.ceil(2 * p * (1 - p) * (z_alpha + z_beta) ** 2 / (mde ** 2))

print("Sample size per variant (p=0.05, MDE=0.005):", sample_size_prop(0.05, 0.005))

# 2. SRM chi-square check (1 df): p = erfc(sqrt(chi2 / 2))
def srm_check(n_c, n_t, p_c=0.5):
    total = n_c + n_t
    e_c, e_t = total * p_c, total * (1 - p_c)
    chi2 = (n_c - e_c) ** 2 / e_c + (n_t - e_t) ** 2 / e_t
    p_val = math.erfc(math.sqrt(chi2 / 2.0))
    return chi2, p_val

chi2_bad, p_bad = srm_check(50400, 49600)
print(f"SRM (50,400 vs 49,600): chi2={chi2_bad:.2f}, p={p_bad:.5f}")

# 3. CUPED variance reduction with pre-experiment covariate X
n = 2000
x_pre = [random.gauss(50, 15) for _ in range(n)]
treat = [1 if i >= n // 2 else 0 for i in range(n)]
y_post = [0.8 * x_pre[i] + 2.0 * treat[i] + random.gauss(0, 8) for i in range(n)]

mx, my = statistics.mean(x_pre), statistics.mean(y_post)
cov_xy = sum((x - mx) * (y - my) for x, y in zip(x_pre, y_post)) / (n - 1)
var_x = statistics.variance(x_pre)
theta = cov_xy / var_x

y_cuped = [y - theta * (x - mx) for x, y in zip(x_pre, y_post)]

def diff_and_se(vals):
    c = vals[:n // 2]
    t = vals[n // 2:]
    diff = statistics.mean(t) - statistics.mean(c)
    se = math.sqrt(statistics.variance(c) / len(c) + statistics.variance(t) / len(t))
    return diff, se

d_raw, se_raw = diff_and_se(y_post)
d_cup, se_cup = diff_and_se(y_cuped)
print(f"Raw ATE:   {d_raw:.3f} +/- {1.96*se_raw:.3f} (SE={se_raw:.3f})")
print(f"CUPED ATE: {d_cup:.3f} +/- {1.96*se_cup:.3f} (SE={se_cup:.3f}, var reduction={1 - (se_cup/se_raw)**2:.1%})")
```

---

## Interview questions

> [!interview]
> **Your 50/50 A/B test logged 100,800 control users and 99,200 treatment users. Is that small enough to ignore?**  
> No—that is a classic Sample Ratio Mismatch (SRM). Here $\chi^2 = \frac{(100800 - 99200)^2}{200000} = 12.8$, giving $p \approx 0.00035 < 0.001$. Even a $0.8\%$ gap usually indicates a systemic bug (e.g., treatment crashes before logging exposure, asymmetric bot filtering, or redirect latency), which creates severe selection bias and invalidates all downstream metrics.

> [!interview]
> **How does CUPED reduce variance without introducing bias into an A/B test?**  
> CUPED transforms $Y_i$ into $Y_i' = Y_i - \theta(X_i - \bar{X})$ using a pre-experiment covariate $X_i$ measured *before* treatment assignment. Because randomization ensures $\mathbb{E}[X_T] = \mathbb{E}[X_C]$, subtracting $\theta(X_i - \bar{X})$ has zero expected effect on the difference in means ($\mathbb{E}[\bar{Y}_T' - \bar{Y}_C'] = \mathbb{E}[\bar{Y}_T - \bar{Y}_C]$) while cutting variance by $(1 - \rho_{X,Y}^2)$.

> [!interview]
> **Why can't you compute the standard error of Click-Through Rate ($\text{clicks}/\text{impressions}$) using the binomial formula $\sqrt{\hat{p}(1-\hat{p})/N_{\text{impressions}}}$ when randomization is by `user_id`?**  
> Impressions from the same user are correlated, violating the i.i.d. binomial assumption and making the naive SE artificially small. You must aggregate clicks $C_i$ and impressions $V_i$ at the user level and compute the variance of the ratio $\bar{C}/\bar{V}$ via the Delta Method (or cluster-robust / bootstrap SEs).

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Maths of A/B Tests Quiz](/practice/quiz/ml-stat-maths-of-ab-tests/).

<details>
<summary><strong>1. Using the rule of thumb $n \approx 16\sigma^2 / \delta^2$, if you want to detect an effect half as large, how does the required sample size change?</strong></summary>

It increases by a factor of $4$, because $n$ is inversely proportional to $\delta^2$.
</details>

<details>
<summary><strong>2. What is the first statistical check you should run on any A/B test before reading conversion or revenue?</strong></summary>

The Sample Ratio Mismatch (SRM) $\chi^2$ goodness-of-fit test comparing observed variant counts against the configured traffic split.
</details>

<details>
<summary><strong>3. If a pre-experiment covariate $X$ has correlation $\rho = 0.6$ with the experiment metric $Y$, by what percentage does CUPED reduce variance?</strong></summary>

By $\rho^2 = 0.6^2 = 36\%$ (leaving $1 - 0.36 = 64\%$ of the original variance).
</details>

<details>
<summary><strong>4. Why must a CUPED covariate $X$ never be collected *after* treatment assignment?</strong></summary>

If $X$ is affected by the treatment, subtracting $\theta(X_i - \bar{X})$ removes part of the treatment effect itself, introducing post-treatment bias.
</details>

<details>
<summary><strong>5. Why does O'Brien-Fleming group sequential testing use a very strict boundary (e.g., $|Z| > 4.3$) at early looks?</strong></summary>

To spend almost none of the $\alpha$ budget early on, keeping the final boundary close to $1.96$ so fixed-horizon power is largely preserved.
</details>

<details>
<summary><strong>6. When analyzing CTR ($\text{clicks}/\text{views}$) in a user-randomized test, what does the Delta Method account for?</strong></summary>

It accounts for the variance of both user-level clicks and user-level views as well as their within-user covariance $\text{Cov}(C_i, V_i)$.
</details>

## Summary

- **Power Before Launch:** Required sample size grows as $1/\delta^2$; always verify your MDE is realistic for your traffic before starting.
- **SRM Is Non-Negotiable:** A $\chi^2$ split check ($p < 0.001$) catches broken logging, latency drops, and assignment leaks before they corrupt decisions.
- **Variance Reduction & Ratio Metrics:** Use pre-experiment CUPED covariates to cut variance by $(1 - \rho^2)$ and the Delta Method for user-clustered ratio metrics.
- **Valid Sequential Monitoring:** Replace ad-hoc peeking with O'Brien-Fleming boundaries or Always-Valid $p$-values.

---

[$\leftarrow$ Previous: Hypothesis Testing, P-Values and Power](../04-hypothesis-testing-p-values-and-power/README.md) | [Track Overview](../README.md) | [Next: Bayesian Inference: Priors and Posteriors $\rightarrow$](../06-bayesian-inference-priors-and-posteriors/README.md)
