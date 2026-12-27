# Differential Privacy Basics

<!-- hero: hld -->
**Track 14: Privacy & Causal Inference · Lesson 2 of 8** · Prerequisites: [How Models Leak Data](../00-how-models-leak-data/README.md), [Track 11: Probability and Statistics for ML](../../11-probability-and-statistics-for-ml/README.md)

> [!sixty]
> 1. **Differential Privacy bounds worst-case individual influence.** A randomized algorithm $\mathcal{M}$ is $(\varepsilon, \delta)$-DP if adding or removing any single person's record changes the output distribution by at most a multiplicative factor $e^\varepsilon$ plus an additive failure probability $\delta \ll 1/N$.
> 2. **Noise scales with sensitivity divided by budget ($\Delta f / \varepsilon$).** Global sensitivity $\Delta f$ measures the maximum amount one record can shift a query's output; smaller $\varepsilon$ (stricter privacy) or larger $\Delta f$ requires wider noise.
> 3. **Laplace uses $L_1$ sensitivity; Gaussian uses $L_2$ sensitivity.** Pure $(\varepsilon, 0)$-DP uses $\text{Lap}(\Delta_1 f / \varepsilon)$, while high-dimensional vector queries (like ML gradients) use $(\varepsilon, \delta)$-DP with Gaussian noise $\mathcal{N}(0, \sigma^2 I)$ to benefit from $L_2$ scaling ($\sqrt{d}$ vs. $d$).
> 4. **Privacy budgets compose—and never regenerate.** Sequential queries on the same data consume budget additively ($\sum \varepsilon_i$, or $\tilde{O}(\sqrt{k}\varepsilon)$ under advanced composition), whereas disjoint-partition queries compose in parallel ($\max_i \varepsilon_i$).
> 5. **Post-processing is completely free.** Any deterministic or randomized transformation applied solely to a DP output (clipping, rounding, plotting, downstream training) cannot degrade $(\varepsilon, \delta)$-DP.

## Roadmap

Heuristic anonymization fails because attackers always have auxiliary datasets. Differential Privacy (Dwork et al., 2006) replaces brittle syntactic rules with a mathematical guarantee on the *algorithm* itself: an adversary observing the output cannot tell whether any specific individual participated in the dataset.

After this lecture you will be able to:
- State and interpret the formal $(\varepsilon, \delta)$-Differential Privacy inequality for neighboring datasets $D \sim D'$.
- Compute $L_1$ and $L_2$ **global sensitivity** for counting, sum, and mean queries and calibrate **Laplace** and **Gaussian** noise.
- Implement **Randomized Response** for local differential privacy without a trusted curator.
- Track total privacy expenditure across pipelines using **Sequential Composition**, **Parallel Composition**, and **Post-Processing Immunity**.

> [!key]
> Differential Privacy is a property of the *randomized query mechanism*, not the dataset: it guarantees plausible deniability for every individual by ensuring that any output $S$ has nearly the same probability whether a person's data is included or omitted.

<!-- play: ml-causal-confounder-lab -->

---

## Why This Matters

In 2018, the U.S. Census Bureau discovered that traditional disclosure avoidance (swapping households and suppressing small tables) could no longer protect the 2020 Decennial Census. Using commercial credit-bureau databases and modern SAT solvers, Census researchers reconstructed exact block-level race, age, and sex records for 17% of the U.S. population—and 52 million people with 100% accuracy—from published aggregate tables.

In ML and analytics platforms, the exact same **differencing attack** occurs whenever teams publish un-noised aggregates or slice-by-slice metrics:
1. **Differencing Attack on Count Queries:** An HR dashboard reports `count(salary > $200k) = 14` on Monday. After Alice joins the team on Tuesday, it reports `count(salary > $200k) = 15`. Even without Alice's name, her salary is exposed with 100% certainty.
2. **Budget Exhaustion in Production:** An analytics API answers 1,000 uncoordinated SQL queries per day with $\varepsilon = 0.5$ each. Without a central privacy-budget ledger, the effective cumulative privacy loss exceeds $\varepsilon = 500$, rendering the guarantee meaningless ($e^{500} \approx 10^{217}$).
3. **Unbounded Sum Sensitivity:** A telemetry pipeline adds Laplace noise calibrated to $\Delta_1 = 100$, forgetting that an outlier user logged $10^7$ events. Because the query was not clamped before aggregation, true sensitivity is unbounded and that single user dominates the noisy output.

---

## 1. Architectural & Mathematical Foundations

### Formal Definition: $(\varepsilon, \delta)$-Differential Privacy

Two datasets $D$ and $D'$ are **neighboring** ($D \sim D'$) if they differ by at most one individual's record (either by adding/removing one row or replacing one row).

A randomized mechanism $\mathcal{M}: \mathcal{D} \to \mathcal{R}$ satisfies **$(\\varepsilon, \\delta)$-Differential Privacy** if for all neighboring datasets $D \sim D'$ and all measurable subsets of outputs $S \subseteq \mathcal{R}$:

$$\Pr[\mathcal{M}(D) \in S] \le e^\varepsilon \Pr[\mathcal{M}(D') \in S] + \delta$$

```mermaid
flowchart LR
    D1["Dataset D (with Alice)"] --> M["Randomized Mechanism M"]
    D2["Dataset D' (without Alice)"] --> M
    M --> O1["Output Distribution M(D)"]
    M --> O2["Output Distribution M(D')"]
    O1 ---|"Ratio <= e^epsilon (+ delta)"| O2
```

> [!model]
> Think of $(\varepsilon, \delta)$-DP like **a slightly blurry camera**: whether Alice steps into the group photo ($D$) or steps out ($D'$), the resulting blurred image distribution is almost indistinguishable ($e^\varepsilon \approx 1 + \varepsilon$ for small $\varepsilon$). Even if an adversary knows everyone else in the room, they cannot prove Alice was there.

- **$\varepsilon$ (Privacy Budget / Loss):** Controls the worst-case log-likelihood ratio. $\varepsilon = 0$ means perfect privacy (output is independent of input); $\varepsilon \in [0.1, 1.0]$ is strong privacy; $\varepsilon > 10$ offers weak protection against targeted membership inference.
- **$\delta$ (Failure Probability):** Allows a tiny probability $\delta$ where the $e^\varepsilon$ ratio may fail. Must satisfy $\delta \ll \frac{1}{N}$ (e.g., $\delta = 10^{-6}$ for $N = 10^5$); setting $\delta \ge 1/N$ permits leaking one entire record outright.

### Global Sensitivity & Noise Mechanisms

For a deterministic query $f: \mathcal{D} \to \mathbb{R}^d$, its **$L_p$ global sensitivity** is the maximum change across *all* possible neighboring pairs $D \sim D'$:

$$\Delta_p f = \max_{D \sim D'} \|f(D) - f(D')\|_p$$

#### 1. The Laplace Mechanism (Pure $(\varepsilon, 0)$-DP)

For $f: \mathcal{D} \to \mathbb{R}^d$, add independent Laplace noise $\text{Lap}(b)$ with scale $b = \frac{\Delta_1 f}{\varepsilon}$ to each coordinate:

$$\mathcal{M}_{\text{Lap}}(D) = f(D) + \left(Y_1, \dots, Y_d\right), \quad Y_i \stackrel{\text{i.i.d.}}{\sim} \text{Lap}\left(\frac{\Delta_1 f}{\varepsilon}\right)$$

The Laplace PDF is $p(y \mid b) = \frac{1}{2b}\exp(-|y|/b)$ with variance $\text{Var}(Y_i) = 2b^2 = 2\left(\frac{\Delta_1 f}{\varepsilon}\right)^2$.

#### 2. The Gaussian Mechanism (Approximate $(\varepsilon, \delta)$-DP)

For $\varepsilon \in (0, 1)$ and $\delta \in (0, 1)$, adding Gaussian noise $\mathcal{N}(0, \sigma^2 I_d)$ achieves $(\varepsilon, \delta)$-DP when:

$$\sigma \ge \frac{\Delta_2 f \sqrt{2 \ln(1.25 / \delta)}}{\varepsilon}$$

Why prefer Gaussian in ML? For a $d$-dimensional unit-norm gradient ($\|g\|_2 \le 1$), $\Delta_2 f = 1$ while $\Delta_1 f = \sqrt{d}$. Gaussian noise scales with $\Delta_2$ instead of $\sqrt{d}\Delta_2$, saving a factor of $\sqrt{d}$ in noise variance!

#### Hand-Worked Numeric Example: Counting Query & Clamped Sum

1. **Counting Query:** *"How many patients in the database have diabetes?"*
   - Adding or removing 1 patient changes the count by at most 1, so $\Delta_1 f = 1$.
   - Suppose true count $f(D) = 420$ and budget $\varepsilon = 0.5$.
   - Laplace scale: $b = \Delta_1 f / \varepsilon = 1 / 0.5 = 2.0$.
   - Standard deviation of noise: $\sigma_{\text{Lap}} = \sqrt{2} b = 2\sqrt{2} \approx 2.83$ patients.
   - Mean Squared Error: $\text{MSE} = 2 b^2 = 8.0$.

2. **Clamped Sum Query:** *"Total purchase amount, clamped to $[0, 500]$ per user."*
   - Without clamping, a billionaire user gives $\Delta_1 f = \infty$.
   - With clamping $x_i \leftarrow \min(\max(x_i, 0), 500)$, $\Delta_1 f = 500$.
   - At $\varepsilon = 1.0$, $b = 500 / 1.0 = 500$, so $\sigma_{\text{Lap}} \approx 707.1$.

> [!pitfall]
> Never compute **local sensitivity** (using the actual maximum in your dataset $D$) to calibrate Laplace or Gaussian noise! If $D$ has max value 50 and $D'$ has max value 5,000, the *noise scale itself* leaks whether the outlier is in $D$. Always use **global sensitivity** enforced by explicit input clipping bounds.

### Composition & Post-Processing Theorems

| Property | Mathematical Rule | Intuition & Engineering Impact |
| :--- | :--- | :--- |
| **Sequential Composition** | Running $k$ mechanisms with $(\varepsilon_i, \delta_i)$ yields $(\sum \varepsilon_i, \sum \delta_i)$-DP | Every query on the same users spends budget; requires a central budget accountant |
| **Advanced Composition** | $k$ identical $(\varepsilon, \delta)$-DP steps give $(\varepsilon', k\delta + \delta')$-DP with $\varepsilon' \approx \varepsilon\sqrt{2k\ln(1/\delta')}$ | Budget grows as $\sqrt{k}$ instead of $k$ when relaxing $\delta'$ slightly |
| **Parallel Composition** | Running $\varepsilon_i$-DP on **disjoint** partitions $D_1, \dots, D_k$ yields $(\max_i \varepsilon_i)$-DP | Group-by histograms (e.g., counts per state) only cost $\varepsilon$ once, not $50\varepsilon$ |
| **Post-Processing** | If $\mathcal{M}$ is $(\varepsilon, \delta)$-DP, then $g(\mathcal{M}(D))$ is $(\varepsilon, \delta)$-DP for any $g$ | Clipping negative noisy counts to 0 or training downstream models costs zero extra $\varepsilon$ |

---

## 2. Production Implementation & Try It Live

### Local DP: Randomized Response (No Trusted Curator)

When users don't trust the central server, each user perturbs their own binary answer $x_i \in \{0, 1\}$ before sending it (Warner, 1965):
- With probability $p = \frac{e^\varepsilon}{1 + e^\varepsilon}$, report true $x_i$.
- With probability $1 - p = \frac{1}{1 + e^\varepsilon}$, report $1 - x_i$.

The ratio $\frac{\Pr[\text{report } 1 \mid x=1]}{\Pr[\text{report } 1 \mid x=0]} = \frac{p}{1 - p} = e^\varepsilon$, satisfying pure $\varepsilon$-Local DP. The server debiases the empirical fraction $\hat{q}$ via:

$$\hat{\pi} = \frac{\hat{q} - (1 - p)}{2p - 1}$$

### Try It Live (Browser Python)

This pure-Python script implements the **Laplace Mechanism** (via exact inverse-CDF sampling) and **Randomized Response**, verifying how estimation RMSE scales as $\sqrt{2}\Delta f / \varepsilon$ across privacy budgets $\varepsilon$:

```python
import math
import random

def sample_laplace(rng, scale):
    # Inverse CDF of Lap(0, b): -b * sgn(u) * ln(1 - 2|u|) for u in (-0.5, 0.5)
    u = rng.uniform(-0.5, 0.5)
    if u == 0.0:
        return 0.0
    sign = 1.0 if u > 0 else -1.0
    return -scale * sign * math.log(1.0 - 2.0 * abs(u))

def laplace_count(rng, true_count, eps, sensitivity=1.0):
    return true_count + sample_laplace(rng, sensitivity / eps)

def randomized_response_estimate(rng, true_bits, eps):
    p = math.exp(eps) / (1.0 + math.exp(eps))
    reported = [b if rng.random() < p else (1 - b) for b in true_bits]
    q_hat = sum(reported) / len(reported)
    return (q_hat - (1.0 - p)) / (2.0 * p - 1.0)

rng = random.Random(42)
true_count = 420
trials = 1000

print("=== Central DP: Laplace Mechanism (true_count=420, sensitivity=1) ===")
for eps in [0.1, 0.5, 1.0, 2.0]:
    errs = [(laplace_count(rng, true_count, eps) - true_count) ** 2 for _ in range(trials)]
    emp_rmse = math.sqrt(sum(errs) / trials)
    theo_rmse = math.sqrt(2.0) * (1.0 / eps)
    print(f"eps={eps:<4} | empirical RMSE={emp_rmse:6.2f} | theoretical RMSE={theo_rmse:6.2f}")

print("\n=== Local DP: Randomized Response (N=5000, true_rate=0.30) ===")
N = 5000
true_bits = [1 if i < int(0.30 * N) else 0 for i in range(N)]
for eps in [0.5, 1.0, 2.0, 4.0]:
    est = randomized_response_estimate(rng, true_bits, eps)
    print(f"eps={eps:<4} | estimated_rate={est:.4f} (error={abs(est - 0.30):.4f})")
```

---

## 3. Common Pitfalls & Case Study

### Floating-Point & Timing Side Channels

1. **Mironov's Floating-Point Attack (2012):** Naive IEEE-754 floating-point Laplace sampling produces discrete gaps in representable floats that differ between $D$ and $D'$, technically violating pure $\varepsilon$-DP. Production libraries (OpenDP, Google DP) use **snapping mechanisms** or discrete Laplace/Gaussian sampling over integers.
2. **Parallel vs. Sequential Confusion:** If a user can belong to *multiple* histogram buckets (e.g., `"tags clicked this week"`), the partitions are **not disjoint**—adding one user changes up to $k$ buckets! Sensitivity becomes $k$ (or requires bounding user contributions to at most $L_0 \le m$ buckets).

### Case Study: Telemetry Analytics Without Unbounded Sensitivity

A mobile app team wanted to publish daily crash-count averages per OS version with $\varepsilon = 1.0$. Initially, they computed `sum(crashes) / count(users)` using raw `sum(crashes)`. One QA test device stuck in a crash loop logged `48,000` crashes in a single day, forcing global sensitivity to be effectively unbounded.

**Fix:**
1. **Per-user contribution bounding:** Clamp each user's daily crashes to $[0, 10]$ before aggregation ($\Delta_1(\text{sum}) = 10$, $\Delta_1(\text{count}) = 1$).
2. **Split budget:** Allocate $\varepsilon_1 = 0.7$ to the clamped sum and $\varepsilon_2 = 0.3$ to the user count (total $\varepsilon = 1.0$ by sequential composition).
3. **Parallel composition across OS versions:** Since each device reports a single OS version, publishing all OS buckets costs $\varepsilon = 1.0$ total, not $1.0 \times |\text{OS}|$.
4. **Post-processing:** Clamp noisy counts to $\max(\text{noisy\_count}, 1)$ before dividing to prevent division-by-zero.

---

> [!cheatsheet] Differential Privacy Basics — Master Cheat Sheet
> ### 1. Core Equations
> - **$(\varepsilon, \delta)$-DP:** $\Pr[\mathcal{M}(D) \in S] \le e^\varepsilon \Pr[\mathcal{M}(D') \in S] + \delta$.
> - **Laplace Mechanism:** $\mathcal{M}(D) = f(D) + \text{Lap}(\Delta_1 f / \varepsilon)$, variance $= 2(\Delta_1 f / \varepsilon)^2$.
> - **Gaussian Mechanism:** $\sigma \ge \Delta_2 f \sqrt{2\ln(1.25/\delta)} / \varepsilon$.
> - **Randomized Response:** $p = \frac{e^\varepsilon}{1 + e^\varepsilon}$, $\hat{\pi} = \frac{\hat{q} - (1-p)}{2p - 1}$.
>
> ### 2. Composition Rules
> - **Sequential:** $\varepsilon_{\text{total}} = \sum_i \varepsilon_i$ (or $\approx \varepsilon\sqrt{2k\ln(1/\delta')}$ via advanced composition).
> - **Parallel (disjoint partitions):** $\varepsilon_{\text{total}} = \max_i \varepsilon_i$.
> - **Post-processing:** Zero additional privacy cost for any downstream function $g(\mathcal{M}(D))$.
>
> ### 3. Engineering Checklist
> - [ ] Explicitly bound per-user contributions (clamping) before computing sensitivity
> - [ ] Set $\delta \ll 1/N$ (never $\delta \ge 1/N$)
> - [ ] Track cumulative $(\varepsilon, \delta)$ in a central privacy ledger across all queries
> - [ ] Use discrete/snapping noise implementations in production rather than naive float sampling

---

## Interview questions

> [!interview]
> **Why must $\delta$ in $(\varepsilon, \delta)$-Differential Privacy always satisfy $\delta \ll 1/N$?**  
> A mechanism that releases one randomly chosen user's entire record in plaintext with probability $1/N$ (and outputs noise otherwise) satisfies $(0, 1/N)$-DP! Thus, $\delta \ge 1/N$ allows catastrophic privacy failure for real individuals in the dataset. Setting $\delta \ll 1/N$ (e.g., $10^{-6}$ for $N=10^5$) makes outright record release cryptographically negligible.

> [!interview]
> **Why does a group-by histogram over 50 U.S. states cost only $\varepsilon$ instead of $50\varepsilon$?**  
> If every individual resides in at most one state, the state partitions are mutually disjoint. By **Parallel Composition**, adding or removing one person affects at most one state bucket, so releasing all 50 noisy counts consumes $\max_i \varepsilon_i = \varepsilon$ total budget. (If a user can appear in up to $k$ buckets, sensitivity scales by $k$ or $k\varepsilon$.)

> [!interview]
> **When would you choose the Gaussian mechanism over the Laplace mechanism?**  
> For high-dimensional vector queries such as ML model gradients. A vector of dimension $d$ clipped to $L_2$ norm $C$ has $\Delta_2 f = C$, whereas its $L_1$ sensitivity can be as large as $\sqrt{d}\,C$. Gaussian noise scales with $\Delta_2 f$, avoiding the extra $\sqrt{d}$ noise penalty in exchange for a tiny $\delta > 0$.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Differential Privacy Basics Quiz](/practice/quiz/ml-priv-differential-privacy-basics/).

<details>
<summary><strong>1. If a counting query has $\Delta_1 f = 1$ and you halve the privacy budget $\varepsilon$ from $1.0$ to $0.5$, how does the Laplace noise variance change?</strong></summary>

Variance is $2(\Delta_1 f / \varepsilon)^2$, so halving $\varepsilon$ doubles the scale $b$ and **quadruples ($4\times$)** the noise variance.
</details>

<details>
<summary><strong>2. Does clamping negative noisy counts to zero ($\max(\tilde{c}, 0)$) consume additional privacy budget?</strong></summary>

No. By **Post-Processing Immunity**, any function applied purely to the output of an $(\varepsilon, \delta)$-DP mechanism preserves $(\varepsilon, \delta)$-DP with zero extra budget cost.
</details>

<details>
<summary><strong>3. What is the difference between Central DP and Local DP (e.g., Randomized Response)?</strong></summary>

In Central DP, a trusted curator sees raw data and adds noise to aggregate outputs; in Local DP, each user perturbs their own record before sending it, so even the server never sees raw values (at the cost of higher noise variance).
</details>

<details>
<summary><strong>4. If you run 4 independent queries on the same dataset, each with $\varepsilon = 0.25$, what is the total privacy loss under basic sequential composition?</strong></summary>

$\varepsilon_{\text{total}} = 4 \times 0.25 = 1.0$.
</details>

<details>
<summary><strong>5. Why is it invalid to set sensitivity $\Delta f$ using the observed maximum value in the current dataset?</strong></summary>

The observed maximum depends on the dataset itself (local sensitivity); using it to scale noise leaks whether an extreme outlier is present. Global sensitivity must be enforced independently via fixed clipping bounds.
</details>

<details>
<summary><strong>6. In Randomized Response with $\varepsilon = \ln(3)$, what is the probability $p$ of reporting the true bit?</strong></summary>

$p = \frac{e^{\ln 3}}{1 + e^{\ln 3}} = \frac{3}{4} = 0.75$.
</details>

## Summary

- **$(\varepsilon, \delta)$-DP** bounds the log-likelihood ratio between neighboring datasets differing by one individual, providing formal plausible deniability.
- **Global Sensitivity** ($\Delta_1 f, \Delta_2 f$) determines how much noise **Laplace** or **Gaussian** mechanisms must add; unbounded queries must be explicitly clamped.
- **Composition & Post-Processing:** Sequential queries accumulate budget (linearly or via $\sqrt{k}$ advanced composition), disjoint partitions compose in parallel, and post-processing is free.
- **Local DP (Randomized Response)** eliminates the trusted curator by perturbing data client-side, trading higher variance for stronger trust boundaries.
- **Up Next:** [Training with Differential Privacy](../02-training-with-differential-privacy/README.md) applies Gaussian sensitivity and composition to neural network training via DP-SGD.

---

Previous: [How Models Leak Data](../00-how-models-leak-data/README.md) · Next: [Training with Differential Privacy](../02-training-with-differential-privacy/README.md) · Track overview: [Track: Privacy and Causal Inference](../README.md)
