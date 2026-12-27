# Module 06: Bayesian Inference: Priors, Posteriors, and Credible Intervals

<!-- hero: hld -->
**Track 11: Probability & Statistics for ML · Lesson 7 of 9** · Prerequisites: [Module 02: Estimation: Bias, Variance and Maximum Likelihood](../02-estimation-bias-variance-and-maximum-likelihood/README.md) and [Module 03: Confidence Intervals](../03-confidence-intervals/README.md)

> [!sixty]
> 1. **Bayes updates beliefs from prior to posterior.** $p(\theta \mid D) \propto p(D \mid \theta)\,p(\theta)$ turns a prior distribution and observed data likelihood into a full posterior distribution over $\theta$.
> 2. **Conjugate priors give closed-form updates.** A $\text{Beta}(\alpha, \beta)$ prior with $k$ successes in $n$ Binomial trials updates instantly to $\text{Beta}(\alpha + k, \beta + n - k)$.
> 3. **Credible intervals answer what people *think* CIs answer.** A $95\%$ Bayesian credible interval $[L, U]$ literally means $P(L \le \theta \le U \mid D) = 0.95$.
> 4. **MAP estimation is regularized MLE.** Maximizing the log-posterior $\log p(D \mid \theta) + \log p(\theta)$ recovers L2 (Ridge) under a Gaussian prior and L1 (Lasso) under a Laplace prior.
> 5. **Large data overwhelms weak priors, but sparse data leans on them.** With small $n$, priors prevent $0/0$ or $100\%$ overfitting (empirical Bayes / shrinkage); as $n \to \infty$, posterior concentrates around the MLE.

> **Estimated Reading Time:** 45 minutes  
> **Target Audience:** ML Engineers, Experimentation Engineers, and Data Scientists building Thompson Sampling bandits, calibration pipelines, and hierarchical models

> [!TIP]
> **The Golden Rule of Bayesian Inference:** **Treat parameters $\theta$ as uncertain quantities with probability distributions, not fixed constants—and always state your prior explicitly so anyone can audit how much came from prior belief versus data.** As data grows, the likelihood dominates; when data is sparse, a principled prior prevents extreme overconfident estimates.

## Roadmap

Frequentist methods treat parameters as fixed unknowns and describe how procedures behave over repeated samples. Bayesian inference flips the lens: given the data we actually observed, what is the probability distribution of the parameter $\theta$? That single shift powers Thompson Sampling in recommender systems, cold-start CTR smoothing, and L1/L2 regularization.

After this lecture you will be able to:
- Apply Bayes' theorem to continuous parameters, separating prior, likelihood, posterior, and marginal likelihood.
- Derive closed-form conjugate posterior updates for Beta-Binomial and Normal-Normal models.
- Contrast Bayesian credible intervals with frequentist confidence intervals and compute Expected Loss for A/B decisions.
- Show mathematically how MAP estimation equals regularized MLE (Gaussian $\to$ L2, Laplace $\to$ L1).

> [!key]
> Bayesian inference combines a prior $p(\theta)$ with data likelihood $p(D \mid \theta)$ to yield a posterior distribution $p(\theta \mid D)$ that directly supports probability statements, sequential updating, and decision-theoretic expected loss.

<!-- play: ml-ab-power-lab -->

---

## Why This Matters

In 2020, an ad-tech ranking team deployed a new contextual bandit for cold-start ads. A newly onboarded advertiser received $2$ impressions and $2$ clicks—an empirical CTR of $100\%$ ($\hat{p} = 1.0$). Because the team used raw MLE without a prior, the serving engine ranked this unproven ad above established ads with $5.2\%$ CTR across $100{,}000$ impressions, burning budget on noisy cold-start inventory.

Conversely, another ad with $0$ clicks in $10$ impressions got $\hat{p} = 0.0$ and was permanently starved of traffic!

Switching to a **Beta-Binomial Bayesian model** with a weakly informative empirical prior $\text{Beta}(\alpha_0 = 2, \beta_0 = 38)$ (prior mean $5\%$, equivalent weight $40$ impressions) immediately fixed both pathologies:
- The $2/2$ ad updated to $\text{Beta}(4, 38)$, posterior mean $\frac{4}{42} = 9.5\%$ with wide uncertainty—explored via **Thompson Sampling** without hijacking top slots.
- The $0/10$ ad updated to $\text{Beta}(2, 48)$, posterior mean $\frac{2}{50} = 4.0\%$—gracefully shrunk toward the marketplace average rather than killed permanently.

---

## 1. Architectural & Theoretical Foundations

In Bayesian inference, $\theta$ is modeled as a random variable. Before seeing data $D$, we specify a **prior** $p(\theta)$. After observing $D$ with **likelihood** $p(D \mid \theta)$, Bayes' rule produces the **posterior**:

$$p(\theta \mid D) = \frac{p(D \mid \theta)\,p(\theta)}{p(D)}, \quad \text{where } p(D) = \int p(D \mid \theta)\,p(\theta)\,d\theta$$

Because the evidence $p(D)$ does not depend on $\theta$, we work with the unnormalized kernel $p(\theta \mid D) \propto p(D \mid \theta)\,p(\theta)$ whenever the posterior belongs to a known family (**conjugacy**).

> [!model]
> Think of Bayesian updating as **a weighted tug-of-war between your prior and the data**: the prior anchors the estimate at $\mu_0$ with weight $n_0$ "pseudo-observations," each new data point pulls toward the observed sample mean with weight $1$, and the posterior's width shrinks as total weight $n_0 + n$ grows.

```mermaid
flowchart LR
    Prior["Prior p(theta)<br/>Beta(alpha, beta)"] --> Combine(("Bayes' Rule<br/>Multiply"))
    Lik["Likelihood p(D | theta)<br/>Binomial(k, n)"] --> Combine
    Combine --> Post["Posterior p(theta | D)<br/>Beta(alpha+k, beta+n-k)"]
    Post -->|"Next batch of data<br/>(Sequential)"| Prior
```

---

## 2. Conjugate Families: Hand-Worked Derivations

### Beta-Binomial (Conversion Rates & CTR)

Suppose $p \sim \text{Beta}(\alpha, \beta)$ with density $p(\theta) \propto \theta^{\alpha - 1}(1 - \theta)^{\beta - 1}$, and we observe $k$ conversions in $n$ independent trials, $p(D \mid \theta) \propto \theta^k (1 - \theta)^{n - k}$. Multiplying them:

$$p(\theta \mid D) \propto \theta^{\alpha + k - 1}(1 - \theta)^{\beta + n - k - 1} \implies \theta \mid D \sim \text{Beta}(\alpha + k,\; \beta + n - k)$$

The posterior mean is a convex combination of the prior mean $\frac{\alpha}{\alpha+\beta}$ and the MLE $\frac{k}{n}$:

$$\mathbb{E}[\theta \mid D] = \frac{\alpha + k}{\alpha + \beta + n} = \left(\frac{\alpha+\beta}{\alpha+\beta+n}\right)\frac{\alpha}{\alpha+\beta} + \left(\frac{n}{\alpha+\beta+n}\right)\frac{k}{n}$$

**Numerical example:** Prior $\text{Beta}(2, 38)$ (mean $0.05$). Observe $k = 12$ conversions in $n = 100$ visits. Posterior is $\text{Beta}(14, 126)$ with mean $\frac{14}{140} = 0.10$, pulled halfway between $0.05$ and the MLE $0.12$.

### Normal-Normal (Continuous Means with Known $\sigma^2$)

If prior $\mu \sim \mathcal{N}(\mu_0, \tau_0^2)$ and data $x_1, \dots, x_n \sim \mathcal{N}(\mu, \sigma^2)$, precision ($\text{precision} = 1/\text{variance}$) simply adds!

$$\frac{1}{\tau_n^2} = \frac{1}{\tau_0^2} + \frac{n}{\sigma^2}, \qquad \mu_n = \tau_n^2 \left(\frac{\mu_0}{\tau_0^2} + \frac{n\bar{x}}{\sigma^2}\right)$$

---

## 3. Credible Intervals, Expected Loss, and MAP = Regularized MLE

### Credible Intervals vs. Confidence Intervals

| Property | Frequentist 95% Confidence Interval | Bayesian 95% Credible Interval |
| :--- | :--- | :--- |
| **What is random?** | The interval endpoints $[L(D), U(D)]$ | The parameter $\theta \mid D$ |
| **Literal meaning** | 95% of repeated samples trap fixed $\theta$ | $P(L \le \theta \le U \mid D) = 0.95$ given prior + data |
| **Sequential peeking** | Breaks nominal coverage without correction | Posterior updates validly at any sample size $n$ |

### Bayesian A/B Decision Rule: Expected Loss

Instead of a binary $p < 0.05$ cutoff, Bayesian experimentation computes:
1. **Probability to Beat Control:** $P(p_T > p_C \mid D)$
2. **Expected Loss of Shipping Treatment:** $\mathbb{E}[\max(p_C - p_T, 0) \mid D]$—the average conversion loss you suffer if $T$ is actually worse than $C$. You ship when expected loss drops below a business threshold $\epsilon$ (e.g., $0.0001$).

### MAP Estimation = Regularized MLE

Finding the mode of the posterior (**Maximum A Posteriori**, MAP):

$$\hat{\theta}_{\text{MAP}} = \arg\max_\theta \left[\sum_{i=1}^n \log p(x_i \mid \theta) + \log p(\theta)\right]$$

- **Gaussian Prior** $\theta_j \sim \mathcal{N}(0, \tau^2)$ adds $-\frac{1}{2\tau^2}\|\theta\|_2^2$ $\implies$ **L2 / Ridge regularization**.
- **Laplace Prior** $\theta_j \sim \text{Laplace}(0, b)$ adds $-\frac{1}{b}\|\theta\|_1$ $\implies$ **L1 / Lasso regularization**.

> [!pitfall]
> **Using an Unchecked Strong Prior on Small Data:** A tight prior like $\text{Beta}(50, 950)$ injects $1{,}000$ pseudo-observations. On a $200$-user experiment, the prior outweighs the data $5:1$, hiding real regressions. Always run a **prior sensitivity check** (comparing weak vs. informative priors) when $n$ is small.

---

> [!cheatsheet] Bayesian Inference — Master Cheat Sheet
> ### 1. Core Formulas
> - **Bayes' Rule:** $p(\theta \mid D) = \frac{p(D \mid \theta)\,p(\theta)}{p(D)}$.
> - **Beta-Binomial:** $\text{Beta}(\alpha, \beta) + (k \text{ of } n) \to \text{Beta}(\alpha + k, \beta + n - k)$, mean $\frac{\alpha+k}{\alpha+\beta+n}$.
> - **Normal-Normal Precision:** $\tau_n^{-2} = \tau_0^{-2} + n\sigma^{-2}$.
>
> ### 2. ML & Decision Connections
> - **MAP = Regularized MLE:** Gaussian prior $\to$ L2 Ridge; Laplace prior $\to$ L1 Lasso.
> - **Bayesian A/B:** Decide via $P(p_T > p_C \mid D)$ and Expected Loss $\mathbb{E}[\max(p_C - p_T, 0)]$.
>
> ### 3. Bayesian Modeling Checklist
> - [ ] State prior hyperparameters ($\alpha_0, \beta_0$ or $\mu_0, \tau_0$) and their effective pseudo-sample size
> - [ ] Verify posterior convergence with a prior-sensitivity check
> - [ ] Report both $95\%$ credible interval and expected loss for decisions

---

### Try It Live (Browser Python)

Run this pure-Python Beta-Binomial Bayesian A/B analyzer using `random.betavariate` to compute posterior means, 95% credible intervals, $P(p_T > p_C)$, and Expected Loss:

```python
import random
import statistics

random.seed(42)

# Weakly informative prior: Beta(2, 38) -> prior mean = 5%
alpha0, beta0 = 2, 38

# Observed A/B data
k_c, n_c = 48, 1000   # Control: 4.8%
k_t, n_t = 65, 1000   # Treatment: 6.5%

# Exact conjugate posteriors
a_c, b_c = alpha0 + k_c, beta0 + (n_c - k_c)
a_t, b_t = alpha0 + k_t, beta0 + (n_t - k_t)

# Monte Carlo draws from both Beta posteriors
draws = 20_000
samples_c = [random.betavariate(a_c, b_c) for _ in range(draws)]
samples_t = [random.betavariate(a_t, b_t) for _ in range(draws)]

prob_t_beats_c = sum(1 for t, c in zip(samples_t, samples_c) if t > c) / draws
expected_loss_t = sum(max(c - t, 0.0) for t, c in zip(samples_t, samples_c)) / draws

diffs = sorted(t - c for t, c in zip(samples_t, samples_c))
ci_low, ci_high = diffs[int(0.025 * draws)], diffs[int(0.975 * draws)]

print(f"Control posterior mean:   {a_c / (a_c + b_c):.4f}")
print(f"Treatment posterior mean: {a_t / (a_t + b_t):.4f}")
print(f"95% Credible Interval (T - C): [{ci_low:+.4f}, {ci_high:+.4f}]")
print(f"P(p_T > p_C | data):      {prob_t_beats_c:.3f}")
print(f"Expected loss if ship T:  {expected_loss_t:.5f}")
```

---

## Interview questions

> [!interview]
> **How does a Bayesian 95% credible interval differ from a frequentist 95% confidence interval?**  
> A frequentist 95% CI is a random interval around a fixed parameter: 95% of repeated samples produce intervals containing $\theta$. A Bayesian 95% credible interval treats the observed data as fixed and $\theta$ as random, meaning there is literally a 95% posterior probability that $\theta$ lies inside $[L, U]$ given the prior and data.

> [!interview]
> **Explain why L2 (Ridge) and L1 (Lasso) regularization can be viewed as Bayesian MAP estimation.**  
> Maximizing the log-posterior $\log p(D \mid \theta) + \log p(\theta)$ adds a penalty equal to $\log p(\theta)$ to the log-likelihood. A zero-mean Gaussian prior $\mathcal{N}(0, \tau^2)$ contributes $-\frac{1}{2\tau^2}\|\theta\|_2^2$ (L2 Ridge), while a zero-mean Laplace prior contributes $-\frac{1}{b}\|\theta\|_1$ (L1 Lasso).

> [!interview]
> **Why is Beta-Binomial updating ideal for cold-start ad CTR estimation and Thompson Sampling?**  
> A $\text{Beta}(\alpha_0, \beta_0)$ prior acts as $\alpha_0 + \beta_0$ pseudo-impressions, preventing extreme $0\%$ or $100\%$ CTR estimates on low-traffic ads. As clicks and impressions arrive, the posterior updates in $O(1)$ arithmetic to $\text{Beta}(\alpha_0 + k, \beta_0 + n - k)$, and sampling a draw from each ad's posterior naturally balances exploration and exploitation (Thompson Sampling).

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Bayesian Inference Quiz](/practice/quiz/ml-stat-bayesian-priors-posteriors/).

<details>
<summary><strong>1. Starting from a $\text{Beta}(1, 1)$ uniform prior, you observe $3$ successes in $10$ trials. What is the posterior distribution?</strong></summary>

$\text{Beta}(1 + 3,\; 1 + 10 - 3) = \text{Beta}(4, 8)$, with posterior mean $\frac{4}{12} = 0.333$.
</details>

<details>
<summary><strong>2. In a Normal-Normal conjugate model, how do prior precision and data precision combine?</strong></summary>

They add directly: $\tau_n^{-2} = \tau_0^{-2} + n\sigma^{-2}$.
</details>

<details>
<summary><strong>3. What happens to the posterior distribution as sample size $n \to \infty$ (for any positive prior)?</strong></summary>

The likelihood overwhelms the prior, and the posterior concentrates around the Maximum Likelihood Estimate (Bernstein–von Mises theorem).
</details>

<details>
<summary><strong>4. Which prior distribution over model weights corresponds to L1 (Lasso) regularization under MAP estimation?</strong></summary>

A zero-mean Laplace (double-exponential) prior $p(\theta_j) \propto \exp(-|\theta_j|/b)$.
</details>

<details>
<summary><strong>5. In Bayesian A/B testing, what does Expected Loss $\mathbb{E}[\max(p_C - p_T, 0) \mid D]$ measure?</strong></summary>

The expected conversion-rate downside suffered if you ship Treatment $T$ when Control $C$ is actually better.
</details>

<details>
<summary><strong>6. What is empirical Bayes (shrinkage) in one sentence?</strong></summary>

Estimating the prior hyperparameters $(\alpha_0, \beta_0)$ from the broader population of groups/items so sparse items shrink toward the group average.
</details>

## Summary

- **Bayes' Rule Updates Beliefs:** $p(\theta \mid D) \propto p(D \mid \theta)\,p(\theta)$ combines prior knowledge with observed data.
- **Conjugate Updates:** Beta-Binomial and Normal-Normal models give exact, $O(1)$ sequential posterior updates.
- **Direct Probability & Decisions:** Credible intervals and Expected Loss support intuitive, actionable A/B decisions without $p$-value gymnastics.
- **MAP Unifies Regularization:** Gaussian priors yield L2 Ridge; Laplace priors yield L1 Lasso.

---

[$\leftarrow$ Previous: The Maths of A/B Tests](../05-the-maths-of-a-b-tests/README.md) | [Track Overview](../README.md) | [Next: The Bootstrap and Resampling $\rightarrow$](../07-the-bootstrap-and-resampling/README.md)
