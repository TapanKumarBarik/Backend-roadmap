# Module 07: Maximum Likelihood (MLE) and Maximum A Posteriori (MAP) Estimation

> **Prerequisites:** [Track 02, Module 06: Probability Distributions, Expectation, and Bayes Theorem](../06-probability-distributions-and-bayes-theorem/README.md). Comfort with derivatives and partial derivatives, and with matrix transposes and inverses.  
> **Estimated Time:** 120-140 minutes with the lab and the programs  
> **Target Audience:** Machine learning engineers and backend engineers who want to see where everyday loss functions and regularisation penalties come from, and what a model does with a small or awkward sample.

> [!TIP]
> **The Golden Rule of Parameter Estimation:** **Maximum likelihood** picks the parameter that makes the data you saw most probable, and it trusts the data completely: 4 successes in 4 trials gives a probability of 1. **Maximum a posteriori (MAP)** multiplies the likelihood by a prior, so it is the same estimate pulled towards what you believed before. A Gaussian prior on the weights is $L_2$ regularisation (ridge); a Laplace prior is $L_1$ (lasso). The pull is strong when data is scarce and fades as data grows.

---

## Why This Matters

On 28 January 1986 the space shuttle Challenger was launched at a forecast temperature of 31 F and broke apart after one of the field joints of a solid rocket booster failed. Each of the six field joints has two rubber O-rings. The night before, a decision had to be made, and the discussion included concern that the chance of O-ring trouble depended on launch temperature. The data engineers could look at was the 23 earlier flights: 7 had thermal distress in at least one joint, and **all 4 flights launched below 65 F were among them**. No earlier flight had been launched below 53 F. (The data set is in the UCI repository, donated by David Draper; the analyses are Dalal, Fowlkes and Hoadley, Journal of the American Statistical Association, 1989, and the papers cited in the data set's description.)

That small table is a clean example of estimation under little data. The maximum-likelihood estimate of "the chance that a cold flight has distress" from 4 flights out of 4 is exactly 1. Nobody believes the chance is exactly 1, and nobody believed it of a coin that came up heads three times. A prior is how you say so in the arithmetic. This module builds MLE and MAP from counting, shows them on those 23 flights, and then shows the same idea behind every regularised model you will train.

> The earlier version of this lesson opened with an "ad-tech bidding platform" whose click-through model overflowed after a complete-separation feature, with a latency figure and a revenue loss, and the case study repeated it. No source for that incident exists, so it was removed; the mathematics it illustrated is real and is demonstrated below on a real data set.

---

## Build It Up: From Counting Flights to a Prior

### By Hand: Four Cold Flights

Take the 23 flights and split them at 65 F. Below 65 F there are four flights (launched at 53, 57, 58 and 63 F) and all four had distress. At 65 F and above there are 19 flights, and 3 had distress.

**Pause here.** On paper: (1) the likelihood of "4 of 4" if the chance of distress for a cold flight were $p = 0.5$, $0.8$ and $1$. Which $p$ makes the data most likely? (2) Someone adds a prior worth two imaginary flights, one with distress and one without (a Beta(2, 2) prior). Without calculus, guess where the most probable $p$ moves to: 0.75, 0.83 or 0.95?

<details><summary>Check your answer</summary>

(1) The likelihood of four distress flights in four is $p^4$: 0.0625 at 0.5, 0.4096 at 0.8 and 1.0000 at 1. It keeps rising until $p = 1$, so the maximum-likelihood estimate is **1.000**. (2) Treat the prior as two extra flights: 5 distress out of 6, so the peak is at 5/6 = **0.833**. The program prints the same.

</details>

### The Slow Way: Try 101 Values of p

Without any formula, evaluate the log-likelihood at $p = 0, 0.01, \dots, 1$, add the log of the prior, and keep the best. It works for any model you can write a likelihood for, and it is the model of what every optimiser is doing. It costs one evaluation per candidate, which is hopeless with a hundred parameters.

### One Change at a Time: The Closed Form

For a rate, setting the derivative of the log-posterior to zero gives the MLE $k/n$ and the MAP $(k + a - 1)/(n + a + b - 2)$ for a Beta($a$, $b$) prior: the prior's $a - 1$ imaginary hits and $b - 1$ imaginary misses are simply added to the data. The program shows how a stronger prior pulls further, what happens when the data grows ten times, and ends with the reason everyone works with logarithms. It uses the standard library only, so you can run it here.

```python
"""MLE and MAP on a real, small data set: the 23 space shuttle flights before Challenger (UCI "Challenger USA Space Shuttle O-Ring" data, donated by
David Draper; the "erosion or blowby" file). Each flight has six field joints; a flight "had distress" if at least one joint showed primary O-ring
erosion or blowby. Pairs are (launch temperature in F, number of joints with distress). Challenger itself was launched at 31 F, colder than every flight here."""
import math

FLIGHTS = [(66, 0), (70, 1), (69, 0), (68, 0), (67, 0), (72, 0), (73, 0), (70, 0), (57, 1), (63, 1), (70, 1), (78, 0),
           (67, 0), (53, 2), (67, 0), (75, 0), (70, 0), (81, 0), (76, 0), (79, 0), (75, 2), (76, 0), (58, 1)]

cold = [d > 0 for t, d in FLIGHTS if t < 65]
warm = [d > 0 for t, d in FLIGHTS if t >= 65]

print("== by hand: count the flights ==")
print(f"below 65 F: {sum(cold)} of {len(cold)} flights had distress; temperatures {sorted(t for t, d in FLIGHTS if t < 65)}")
print(f"65 F and above: {sum(warm)} of {len(warm)} flights had distress")
k, n = sum(cold), len(cold)
print(f"maximum likelihood for the cold flights: {k}/{n} = {k / n:.3f}")
print(f"likelihood of that data at p = 0.5, 0.8, 1.0: {0.5 ** 4:.4f}, {0.8 ** 4:.4f}, {1.0 ** 4:.4f}")

print()
print("== the slow way: try 101 values of p and keep the best ==")
a, b = 2, 2  # a Beta(2, 2) prior: one imaginary distress and one imaginary clean flight


def log_likelihood(p, k, n):
    return k * math.log(p) + (n - k) * math.log(1 - p) if 0 < p < 1 else (0.0 if (p == 1 and k == n) or (p == 0 and k == 0) else float("-inf"))


def log_prior(p):
    return (a - 1) * math.log(p) + (b - 1) * math.log(1 - p) if 0 < p < 1 else float("-inf")


grid = [i / 100 for i in range(101)]
best_ml = max(grid, key=lambda p: log_likelihood(p, k, n))
best_map = max(grid, key=lambda p: log_likelihood(p, k, n) + log_prior(p))
print(f"cold flights: best by likelihood {best_ml:.2f}; best by likelihood x Beta({a},{b}) prior {best_map:.2f}")
k2, n2 = sum(warm), len(warm)
print(f"warm flights: best by likelihood {max(grid, key=lambda p: log_likelihood(p, k2, n2)):.2f}; with the prior {max(grid, key=lambda p: log_likelihood(p, k2, n2) + log_prior(p)):.2f}")

print()
print("== one change: the answer in closed form ==")
print(f"{'prior':>12} {'MLE':>7} {'MAP (mode)':>11} {'posterior mean':>15}   (cold flights, {k} of {n})")
for pa, pb in [(1, 1), (2, 2), (3, 3), (5, 5), (10, 10)]:
    mode = (k + pa - 1) / (n + pa + pb - 2)
    mean = (k + pa) / (n + pa + pb)
    print(f"Beta({pa:>2},{pb:>2}) {k / n:>7.3f} {mode:>11.3f} {mean:>15.3f}")
print("with ten times the data (40 of 40) and Beta(2,2):")
print(f"  MLE {40 / 40:.3f}, MAP {(40 + 1) / (40 + 2):.3f}")

print()
print("== why the logarithm: 2,000 coin flips ==")
flips = [1, 0, 0, 1, 1, 0, 1, 0, 0, 0] * 200
product = 1.0
for x in flips:
    product *= 0.4 if x else 0.6
total = sum(math.log(0.4) if x else math.log(0.6) for x in flips)
print(f"product of 2,000 probabilities: {product}; sum of their logs: {total:.2f}")
```

Observed output:

```text
== by hand: count the flights ==
below 65 F: 4 of 4 flights had distress; temperatures [53, 57, 58, 63]
65 F and above: 3 of 19 flights had distress
maximum likelihood for the cold flights: 4/4 = 1.000
likelihood of that data at p = 0.5, 0.8, 1.0: 0.0625, 0.4096, 1.0000

== the slow way: try 101 values of p and keep the best ==
cold flights: best by likelihood 1.00; best by likelihood x Beta(2,2) prior 0.83
warm flights: best by likelihood 0.16; with the prior 0.19

== one change: the answer in closed form ==
       prior     MLE  MAP (mode)  posterior mean   (cold flights, 4 of 4)
Beta( 1, 1)   1.000       1.000           0.833
Beta( 2, 2)   1.000       0.833           0.750
Beta( 3, 3)   1.000       0.750           0.700
Beta( 5, 5)   1.000       0.667           0.643
Beta(10,10)   1.000       0.591           0.583
with ten times the data (40 of 40) and Beta(2,2):
  MLE 1.000, MAP 0.976

== why the logarithm: 2,000 coin flips ==
product of 2,000 probabilities: 0.0; sum of their logs: -1346.02
```

What the output shows. The grid agrees with the closed form: 1.00 for the likelihood and 0.83 with the Beta(2, 2) prior. Stronger priors give 0.750 (Beta(3, 3)), 0.667 (Beta(5, 5)) and 0.591 (Beta(10, 10)), against 1.000 without a prior. With ten times the data (a hypothetical 40 of 40) the same prior moves the estimate only to 0.976: the prior is worth a fixed number of imaginary trials, and the data soon outweighs it. The last block is why likelihoods are never multiplied in code: the product of 2,000 probabilities underflows to 0.0 while the sum of their logs is a perfectly good -1346.02.

![Likelihood, prior and posterior for four cold flights out of four](images/likelihood-prior-posterior.svg)

### Try It: Pull the Estimate With a Prior

Pick the real counts (4 of 4 cold flights, 3 of 19 warm flights, or all 7 of 23), or set your own number of trials and hits. Then set the prior by its mean and by how many imaginary trials it is worth. The teal curve is the likelihood, the grey dashed one the prior and the red one their product, the posterior; the vertical lines mark the MLE and the MAP.

<!-- play: mle-map-curve -->

Things to try:

- **Cold flights, prior strength 2, mean 0.5:** MLE 1.000, MAP 0.833, posterior mean 0.750. Raise the strength to 4, 8 and 18 and the MAP falls to 0.750, 0.667 and 0.591.
- **Warm flights (3 of 19) with the same prior:** MLE 0.158 and MAP 0.190. The prior moves this estimate far less, because 19 flights outweigh two imaginary ones; moving it needs a much stronger prior.
- **Set the strength to "flat":** the MAP equals the MLE, whatever the mean. A flat prior adds nothing.
- **Your own data:** try 0 trials (the posterior is the prior), then 10 of 10 (MAP 0.917 at strength 2), then 60 of 60 (0.984): the estimate approaches 1 as the data grows, and the prior's say shrinks.

---

## 1. Architectural Mental Model

To master parameter estimation, one must clearly separate two opposing operational directions: forward probability and inverse statistical inference.

**Step 1: Forward Process (Generative Simulation)**

```mermaid
flowchart TD
    ThetaKnown["Known Parameter theta"] -->|"Generate Data"| DataGen["Observed Samples D = {x_1, ..., x_N}"]
    P_Law["Probability Function: p(x | theta)<br/>Maps x in Sample Space -> [0, 1]<br/>Integrates to 1 over x"]
```

**Step 2: Inverse Process (Learning / Estimation)**

```mermaid
flowchart TD
    DataFixed["Fixed Observed Data D<br/>(logged from production)"] -->|"Infer Parameters"| ThetaSearch["Parameter Space Theta"]
    L_Law["Likelihood Function: L(theta | D) = p(D | theta)<br/>Maps theta in Parameter Space -> R+<br/>Does NOT integrate to 1 over theta"]
```

### Probability Density vs. Likelihood Function

Consider a parametric probability density function $f(x \mid \theta)$, where $x \in \mathcal{X}$ is a data point in the sample space and $\theta \in \Theta$ is a vector of parameters:

1. **Probability Function ($f(x \mid \theta)$ with fixed $\theta$):**
   The parameter $\theta$ is held constant. The function maps variations in data $x$. Because it represents a valid probability measure, it integrates to 1 over the sample space:
   $$\int_{\mathcal{X}} f(x \mid \theta) \, dx = 1$$

2. **Likelihood Function ($L(\theta \mid \mathcal{D})$ with fixed data $\mathcal{D}$):**
   The data $\mathcal{D} = \{x_1, x_2, \dots, x_N\}$ has already been observed and is held strictly constant. The function maps variations across the parameter space $\theta$:
   $$L(\theta \mid \mathcal{D}) = \prod_{i=1}^N f(x_i \mid \theta)$$
   The likelihood $L(\theta \mid \mathcal{D})$ is **not** a probability density over $\theta$. In general:
   $$\int_{\Theta} L(\theta \mid \mathcal{D}) \, d\theta \ne 1$$
   It measures how plausible or consistent a candidate parameter setting $\theta$ is with respect to the empirical evidence already collected.

### The Log-Likelihood Transform

In computational systems, optimizing the raw likelihood $L(\theta \mid \mathcal{D})$ directly is catastrophic. Because samples are assumed to be independent and identically distributed (i.i.d.), the likelihood is a product of $N$ densities. If $N = 10,000$ and each density value is on the order of $0.05$, the product evaluates to:
$$L(\theta \mid \mathcal{D}) \approx (0.05)^{10,000} \approx 10^{-13,010}$$
Standard IEEE 754 double-precision floating-point format (`float64`) provides approximately 16 decimal digits of precision with a minimum subnormal limit of $10^{-324}$. Any computation involving $(0.05)^{10,000}$ immediately flushes to `0.0` (numerical underflow), destroying all gradient information.

By taking the natural logarithm, we obtain the **log-likelihood** $\ell(\theta)$:
$$\ell(\theta) = \ln L(\theta \mid \mathcal{D}) = \ln \left( \prod_{i=1}^N f(x_i \mid \theta) \right) = \sum_{i=1}^N \ln f(x_i \mid \theta)$$

Because the natural logarithm is a strictly monotonically increasing function on $(0, \infty)$, it preserves the location of the extrema:
$$\arg\max_{\theta \in \Theta} L(\theta \mid \mathcal{D}) = \arg\max_{\theta \in \Theta} \ell(\theta)$$
Taking the logarithm converts products into sums, prevents floating-point underflow, and simplifies the computation of gradients and Hessians.

### The Estimation Spectrum: MLE vs. MAP vs. Full Bayes

Parameter estimation exists along a spectrum defined by how much prior belief is incorporated into the search:

```mermaid
flowchart TD
    MLE["MLE: Maximum Likelihood<br/>theta_MLE = argmax ln p(D | theta)<br/>Fixed parameter, No prior"] -->|"Add prior p(theta)"| MAP["MAP: Maximum A Posteriori<br/>theta_MAP = argmax [ln p(D | theta) + ln p(theta)]<br/>Point estimate at mode of posterior"]
    MAP -->|"Integrate over all theta"| Bayes["Full Bayesian Inference<br/>p(theta | D) = p(D | theta) p(theta) / p(D)<br/>Full distribution over parameters"]
```

- **Maximum Likelihood Estimation (MLE):** Finds the single point $\hat{\theta}_{\text{MLE}}$ that makes the observed data as likely as possible. Equivalent to MAP under an improper, uniform prior ($p(\theta) \propto \text{constant}$).
- **Maximum A Posteriori (MAP):** Finds the single point $\hat{\theta}_{\text{MAP}}$ that maximizes the joint posterior density $p(\theta \mid \mathcal{D}) \propto p(\mathcal{D} \mid \theta) p(\theta)$. It balances data evidence against a prior regularization penalty.
- **Full Bayesian Inference:** Retains the entire posterior distribution $p(\theta \mid \mathcal{D})$, integrating over all possible parameters rather than selecting a single point.

---

## 2. Mathematical Foundation & Geometric Intuition

### Derivation 1: Gaussian Parameter Estimation via MLE

Let $\mathcal{D} = \{x_1, x_2, \dots, x_N\}$ be a set of $N$ scalar measurements drawn independently from a univariate Gaussian distribution $\mathcal{N}(\mu, \sigma^2)$:
$$f(x_i \mid \mu, \sigma^2) = \frac{1}{\sqrt{2\pi\sigma^2}} \exp\left( -\frac{(x_i - \mu)^2}{2\sigma^2} \right)$$

The joint likelihood of the dataset is:
$$L(\mu, \sigma^2 \mid \mathcal{D}) = \prod_{i=1}^N \left( \frac{1}{\sqrt{2\pi\sigma^2}} \exp\left( -\frac{(x_i - \mu)^2}{2\sigma^2} \right) \right) = \left(2\pi\sigma^2\right)^{-\frac{N}{2}} \exp\left( -\frac{1}{2\sigma^2} \sum_{i=1}^N (x_i - \mu)^2 \right)$$

Taking the natural logarithm:
$$\ell(\mu, \sigma^2) = -\frac{N}{2}\ln(2\pi) - \frac{N}{2}\ln(\sigma^2) - \frac{1}{2\sigma^2} \sum_{i=1}^N (x_i - \mu)^2$$

#### 1. Estimating the Mean ($\mu$)
Take the partial derivative of $\ell(\mu, \sigma^2)$ with respect to $\mu$ and equate to zero:
$$\frac{\partial \ell}{\partial \mu} = -\frac{1}{2\sigma^2} \sum_{i=1}^N 2(x_i - \mu)(-1) = \frac{1}{\sigma^2} \sum_{i=1}^N (x_i - \mu) = 0$$

Multiplying both sides by $\sigma^2$:
$$\sum_{i=1}^N x_i - \sum_{i=1}^N \mu = 0 \implies \sum_{i=1}^N x_i - N\mu = 0$$
$$\hat{\mu}_{\text{MLE}} = \frac{1}{N} \sum_{i=1}^N x_i = \bar{x}$$

The MLE estimate of the population mean is simply the arithmetic sample mean.

#### 2. Estimating the Variance ($\sigma^2$)
Let $v = \sigma^2$. Differentiate $\ell(\mu, v)$ with respect to $v$:
$$\frac{\partial \ell}{\partial v} = -\frac{N}{2v} + \frac{1}{2v^2} \sum_{i=1}^N (x_i - \mu)^2 = 0$$

Multiply both sides by $2v^2$:
$$-N v + \sum_{i=1}^N (x_i - \mu)^2 = 0 \implies N v = \sum_{i=1}^N (x_i - \mu)^2$$

Substituting the optimal mean $\hat{\mu}_{\text{MLE}}$:
$$\hat{\sigma}^2_{\text{MLE}} = \frac{1}{N} \sum_{i=1}^N (x_i - \hat{\mu}_{\text{MLE}})^2$$

#### 3. Theoretical Analysis of Bias in Sample Variance
An estimator $\hat{\theta}$ is **unbiased** if its expected value across infinite imaginary repeated experiments equals the true parameter value: $\mathbb{E}[\hat{\theta}] = \theta$.

Let us evaluate the expectation of $\hat{\sigma}^2_{\text{MLE}}$:
$$\mathbb{E}\left[\hat{\sigma}^2_{\text{MLE}}\right] = \mathbb{E}\left[ \frac{1}{N} \sum_{i=1}^N (x_i - \bar{x})^2 \right] = \frac{1}{N} \mathbb{E}\left[ \sum_{i=1}^N \left( (x_i - \mu) - (\bar{x} - \mu) \right)^2 \right]$$

Expanding the algebraic square:
$$\sum_{i=1}^N \left( (x_i - \mu) - (\bar{x} - \mu) \right)^2 = \sum_{i=1}^N (x_i - \mu)^2 - 2(\bar{x} - \mu) \sum_{i=1}^N (x_i - \mu) + \sum_{i=1}^N (\bar{x} - \mu)^2$$

Notice that $\sum_{i=1}^N (x_i - \mu) = N(\bar{x} - \mu)$. Substituting this back:
$$= \sum_{i=1}^N (x_i - \mu)^2 - 2N(\bar{x} - \mu)^2 + N(\bar{x} - \mu)^2 = \sum_{i=1}^N (x_i - \mu)^2 - N(\bar{x} - \mu)^2$$

Now apply the expectation operator $\mathbb{E}[\cdot]$:
$$\mathbb{E}\left[ \sum_{i=1}^N (x_i - \mu)^2 \right] = \sum_{i=1}^N \mathbb{E}\left[(x_i - \mu)^2\right] = \sum_{i=1}^N \text{Var}(x_i) = N\sigma^2$$

Next, compute $\mathbb{E}\left[(\bar{x} - \mu)^2\right]$. Because $\bar{x} = \frac{1}{N}\sum x_i$ is an average of $N$ independent random variables with variance $\sigma^2$:
$$\text{Var}(\bar{x}) = \mathbb{E}\left[(\bar{x} - \mu)^2\right] = \frac{\sigma^2}{N}$$

Therefore:
$$\mathbb{E}\left[ \sum_{i=1}^N (x_i - \bar{x})^2 \right] = N\sigma^2 - N \left( \frac{\sigma^2}{N} \right) = N\sigma^2 - \sigma^2 = (N - 1)\sigma^2$$

Dividing by $N$:
$$\mathbb{E}\left[\hat{\sigma}^2_{\text{MLE}}\right] = \frac{N - 1}{N}\sigma^2 = \sigma^2 - \frac{\sigma^2}{N} \ne \sigma^2$$

> [!IMPORTANT]
> The Maximum Likelihood Estimator for Gaussian variance is **systematically biased downward**. It underestimates the true population variance by a factor of $\frac{N-1}{N}$. Why? Because the sample mean $\bar{x}$ is calculated from the exact same dataset, which minimizes the sum of squared distances to those specific points. To obtain an **unbiased** estimator, we apply **Bessel's correction**, dividing by the remaining degrees of freedom $(N - 1)$:
> $$S^2 = \frac{1}{N - 1} \sum_{i=1}^N (x_i - \bar{x})^2, \qquad \mathbb{E}[S^2] = \sigma^2$$
> As $N \to \infty$, $\frac{N-1}{N} \to 1$, making $\hat{\sigma}^2_{\text{MLE}}$ **asymptotically unbiased**.

---

### Derivation 2: MLE for Linear Regression Derives Ordinary Least Squares (OLS)

Let $y_i \in \mathbb{R}$ be a target scalar and $\mathbf{x}_i \in \mathbb{R}^d$ be a feature vector. Assume the target is generated by a linear combination of features corrupted by additive zero-mean Gaussian observation noise $\epsilon_i \sim \mathcal{N}(0, \sigma^2)$:
$$y_i = \mathbf{w}^\top \mathbf{x}_i + \epsilon_i$$

Because $\epsilon_i = y_i - \mathbf{w}^\top \mathbf{x}_i \sim \mathcal{N}(0, \sigma^2)$, the conditional distribution of $y_i$ given $\mathbf{x}_i$ is:
$$p(y_i \mid \mathbf{x}_i, \mathbf{w}, \sigma^2) = \frac{1}{\sqrt{2\pi\sigma^2}} \exp\left( -\frac{(y_i - \mathbf{w}^\top \mathbf{x}_i)^2}{2\sigma^2} \right)$$

Given a dataset of $N$ pairs $\mathcal{D} = \{(\mathbf{x}_i, y_i)\}_{i=1}^N$ packaged into design matrix $X \in \mathbb{R}^{N \times d}$ and target vector $\mathbf{y} \in \mathbb{R}^N$, the conditional log-likelihood is:
$$\ell(\mathbf{w}, \sigma^2) = \sum_{i=1}^N \ln p(y_i \mid \mathbf{x}_i, \mathbf{w}, \sigma^2) = -\frac{N}{2}\ln(2\pi\sigma^2) - \frac{1}{2\sigma^2} \sum_{i=1}^N (y_i - \mathbf{w}^\top \mathbf{x}_i)^2$$

Expressed in matrix-vector notation:
$$\ell(\mathbf{w}, \sigma^2) = -\frac{N}{2}\ln(2\pi\sigma^2) - \frac{1}{2\sigma^2} \|\mathbf{y} - X\mathbf{w}\|_2^2$$

To find $\hat{\mathbf{w}}_{\text{MLE}}$, we maximize $\ell(\mathbf{w}, \sigma^2)$ with respect to $\mathbf{w}$. Notice that the first term is constant with respect to $\mathbf{w}$, and the scalar $\frac{1}{2\sigma^2} > 0$. Maximizing $-\frac{1}{2\sigma^2}\|\mathbf{y} - X\mathbf{w}\|_2^2$ is mathematically identical to minimizing $\|\mathbf{y} - X\mathbf{w}\|_2^2$:
$$\hat{\mathbf{w}}_{\text{MLE}} = \arg\max_{\mathbf{w}} \ell(\mathbf{w}, \sigma^2) = \arg\min_{\mathbf{w}} \frac{1}{2}\|\mathbf{y} - X\mathbf{w}\|_2^2$$

Expand the squared Euclidean norm:
$$J(\mathbf{w}) = \frac{1}{2} (\mathbf{y} - X\mathbf{w})^\top (\mathbf{y} - X\mathbf{w}) = \frac{1}{2}\left( \mathbf{y}^\top \mathbf{y} - 2\mathbf{w}^\top X^\top \mathbf{y} + \mathbf{w}^\top X^\top X \mathbf{w} \right)$$

Compute the gradient with respect to vector $\mathbf{w}$:
$$\nabla_{\mathbf{w}} J(\mathbf{w}) = -X^\top \mathbf{y} + X^\top X \mathbf{w}$$

Set the gradient to zero:
$$X^\top X \mathbf{w} = X^\top \mathbf{y}$$

Assuming $X^\top X$ is full rank ($d \le N$ with linearly independent columns), we invert $X^\top X$:
$$\hat{\mathbf{w}}_{\text{MLE}} = (X^\top X)^{-1} X^\top \mathbf{y}$$

> [!NOTE]
> This completes the classical proof: **Ordinary Least Squares (OLS) Mean Squared Error minimization is the direct mathematical consequence of Maximum Likelihood Estimation under additive homoscedastic Gaussian noise.** If the true underlying noise is Laplace distributed or heavy-tailed Student-t, the MLE estimator ceases to be OLS.

---

### Derivation 3: MAP Estimation and the Genesis of $L_2$ and $L_1$ Regularization

In Maximum A Posteriori (MAP) estimation, parameters $\mathbf{w}$ are treated not as deterministic constants, but as random variables endowed with a prior distribution $p(\mathbf{w})$.

By Bayes' theorem:
$$p(\mathbf{w} \mid \mathcal{D}) = \frac{p(\mathcal{D} \mid \mathbf{w}) p(\mathbf{w})}{p(\mathcal{D})}$$

Because the evidence $p(\mathcal{D}) = \int p(\mathcal{D} \mid \mathbf{w}) p(\mathbf{w}) d\mathbf{w}$ is independent of $\mathbf{w}$, the MAP point estimator is:
$$\hat{\mathbf{w}}_{\text{MAP}} = \arg\max_{\mathbf{w}} p(\mathbf{w} \mid \mathcal{D}) = \arg\max_{\mathbf{w}} \left[ p(\mathcal{D} \mid \mathbf{w}) p(\mathbf{w}) \right]$$

Applying the monotonic natural logarithm:
$$\hat{\mathbf{w}}_{\text{MAP}} = \arg\max_{\mathbf{w}} \left[ \ln p(\mathcal{D} \mid \mathbf{w}) + \ln p(\mathbf{w}) \right] = \arg\max_{\mathbf{w}} \left[ \ell(\mathbf{w}) + \ln p(\mathbf{w}) \right]$$

#### Scenario A: Gaussian Prior $\implies L_2$ Regularization (Ridge Regression)
Assume a zero-mean isotropic Gaussian prior over the weight vector, with prior variance $\tau^2$:
$$\mathbf{w} \sim \mathcal{N}(\mathbf{0}, \tau^2 I_d) \implies p(\mathbf{w}) = \left(\frac{1}{2\pi\tau^2}\right)^{d/2} \exp\left( -\frac{\|\mathbf{w}\|_2^2}{2\tau^2} \right)$$

Taking the log-prior:
$$\ln p(\mathbf{w}) = -\frac{d}{2}\ln(2\pi\tau^2) - \frac{1}{2\tau^2} \|\mathbf{w}\|_2^2$$

Combine log-likelihood under Gaussian noise and the Gaussian log-prior:
$$\hat{\mathbf{w}}_{\text{MAP}} = \arg\max_{\mathbf{w}} \left[ -\frac{1}{2\sigma^2}\|\mathbf{y} - X\mathbf{w}\|_2^2 - \frac{1}{2\tau^2}\|\mathbf{w}\|_2^2 \right]$$

Multiply by $-2\sigma^2$ (which converts maximization to minimization):
$$\hat{\mathbf{w}}_{\text{MAP}} = \arg\min_{\mathbf{w}} \left[ \|\mathbf{y} - X\mathbf{w}\|_2^2 + \frac{\sigma^2}{\tau^2}\|\mathbf{w}\|_2^2 \right]$$

Defining the regularization hyperparameter $\lambda \equiv \frac{\sigma^2}{\tau^2}$:
$$\hat{\mathbf{w}}_{\text{MAP}} = \arg\min_{\mathbf{w}} \left[ \|\mathbf{y} - X\mathbf{w}\|_2^2 + \lambda \|\mathbf{w}\|_2^2 \right]$$

Differentiating and setting to zero:
$$\nabla_{\mathbf{w}} \left[ (\mathbf{y} - X\mathbf{w})^\top (\mathbf{y} - X\mathbf{w}) + \lambda \mathbf{w}^\top \mathbf{w} \right] = -2X^\top \mathbf{y} + 2X^\top X \mathbf{w} + 2\lambda \mathbf{w} = \mathbf{0}$$
$$(X^\top X + \lambda I_d)\mathbf{w} = X^\top \mathbf{y}$$
$$\hat{\mathbf{w}}_{\text{Ridge}} = (X^\top X + \lambda I_d)^{-1} X^\top \mathbf{y}$$

**Geometric Interpretation:** Even if $X^\top X$ has zero eigenvalues (e.g. collinear columns or $N < d$), the matrix $(X^\top X + \lambda I_d)$ shifts every eigenvalue $\lambda_i \ge 0$ upward to $\lambda_i + \lambda > 0$. The resulting matrix is strictly positive definite and always invertible.

#### Scenario B: Laplace Prior $\implies L_1$ Regularization (Lasso Regression)
Assume independent zero-mean Laplace (double-exponential) priors over each weight component with scale parameter $b$:
$$p(w_j) = \frac{1}{2b} \exp\left( -\frac{|w_j|}{b} \right) \implies p(\mathbf{w}) = \left(\frac{1}{2b}\right)^d \exp\left( -\frac{\|\mathbf{w}\|_1}{b} \right)$$
where $\|\mathbf{w}\|_1 = \sum_{j=1}^d |w_j|$.

Taking the log-prior:
$$\ln p(\mathbf{w}) = -d\ln(2b) - \frac{1}{b} \|\mathbf{w}\|_1$$

The MAP objective becomes:
$$\hat{\mathbf{w}}_{\text{MAP}} = \arg\min_{\mathbf{w}} \left[ \frac{1}{2\sigma^2}\|\mathbf{y} - X\mathbf{w}\|_2^2 + \frac{1}{b}\|\mathbf{w}\|_1 \right] = \arg\min_{\mathbf{w}} \left[ \|\mathbf{y} - X\mathbf{w}\|_2^2 + \gamma \|\mathbf{w}\|_1 \right]$$
where $\gamma \equiv \frac{2\sigma^2}{b}$. This is exactly the **Lasso** objective function.

```mermaid
flowchart TD
    subgraph Priors["Prior Distributions"]
        GaussPrior["Gaussian Prior: p(w) ~ exp(-||w||_2^2 / 2 tau^2)"]
        LaplacePrior["Laplace Prior: p(w) ~ exp(-||w||_1 / b)"]
    end

    subgraph Geometry["Geometric Contours"]
        GaussGeom["Smooth Spherical L2 Contours<br/>||w||_2 <= C<br/>Differentiable at origin"]
        LaplaceGeom["Diamond Polytope L1 Contours<br/>||w||_1 <= C<br/>Sharp corners on axes"]
    end

    subgraph Penalty["Machine Learning Equivalent"]
        Ridge["L2 Ridge Regularization<br/>lambda = sigma^2 / tau^2<br/>Shrinks all weights smoothly"]
        Lasso["L1 Lasso Regularization<br/>gamma = 2 sigma^2 / b<br/>Drives non-informative weights to EXACT ZERO"]
    end

    GaussPrior --> GaussGeom --> Ridge
    LaplacePrior --> LaplaceGeom --> Lasso

---

## 3. Real Case Study: What the 23 Flights Said, and What a Prior Can and Cannot Do

### The Data and an MLE That Needs No Optimiser

The counts are in the first program: 7 of 23 flights had distress, 4 of 4 below 65 F and 3 of 19 at 65 F or above. The cut at 65 F was chosen for this lesson, not by NASA; it is a way to see the problem in a 2 x 2 table.

### A Logistic Regression on Temperature

Workflow 1 fits "had distress" on launch temperature (in units of 10 F from 70 F) by maximum likelihood with statsmodels, then by MAP with a Gaussian prior on the slope, and checks that scikit-learn's L2 penalty is exactly that prior.

```python
"""Workflow 1: a logistic regression of 'had O-ring distress' on launch temperature, by maximum likelihood (statsmodels) and by MAP with a Gaussian
prior on the slope (scikit-learn's L2 penalty, checked against a direct minimisation of the negative log posterior)."""
import numpy as np
import statsmodels.api as sm
from scipy.optimize import minimize
from sklearn.linear_model import LogisticRegression

FLIGHTS = [(66, 0), (70, 1), (69, 0), (68, 0), (67, 0), (72, 0), (73, 0), (70, 0), (57, 1), (63, 1), (70, 1), (78, 0),
           (67, 0), (53, 2), (67, 0), (75, 0), (70, 0), (81, 0), (76, 0), (79, 0), (75, 2), (76, 0), (58, 1)]
temp = np.array([t for t, d in FLIGHTS], dtype=float)
y = np.array([d > 0 for t, d in FLIGHTS], dtype=float)
x = (temp - 70) / 10  # units of 10 F from 70 F, so the slope is "per 10 F colder or warmer"
print(f"{int(y.sum())} flights of {len(y)} had distress; temperatures {int(temp.min())} to {int(temp.max())} F")


def p_at(b0, b1, f):
    return 1 / (1 + np.exp(-(b0 + b1 * (f - 70) / 10)))


print()
print("== maximum likelihood (statsmodels) ==")
fit = sm.Logit(y, sm.add_constant(x)).fit(disp=0)
b0, b1 = fit.params
print(f"intercept {b0:.3f}, slope per 10 F {b1:.3f} (standard error {fit.bse[1]:.3f}); log-likelihood {fit.llf:.3f}")
for f in (31, 53, 66, 80):
    print(f"  P(distress) at {f} F: {p_at(b0, b1, f):.3f}")

print()
print("== MAP: a Gaussian prior N(0, s^2) on the slope, none on the intercept ==")
print(f"{'prior sd s':>10} {'slope':>8} {'P at 53 F':>10} {'P at 31 F':>10}")
for s in (0.5, 1.0, 2.0, 4.0):
    m = LogisticRegression(alpha=1 / s ** 2, solver="lbfgs", tol=1e-10, max_iter=5000).fit(x.reshape(-1, 1), y)
    c0, c1 = m.intercept_[0], m.coef_[0][0]
    print(f"{s:>10.1f} {c1:>8.3f} {p_at(c0, c1, 53):>10.3f} {p_at(c0, c1, 31):>10.3f}")

print()
print("== the penalty is the prior: sklearn against a direct minimisation (s = 1) ==")


def neg_log_posterior(w, s=1.0):
    z = w[0] + w[1] * x
    log_lik = np.sum(y * z - np.logaddexp(0, z))
    return -(log_lik - 0.5 * (w[1] / s) ** 2)


direct = minimize(neg_log_posterior, [0.0, 0.0], method="BFGS", options={"gtol": 1e-10}).x
m = LogisticRegression(alpha=1.0, tol=1e-10, max_iter=5000).fit(x.reshape(-1, 1), y)
print(f"direct:  intercept {direct[0]:.4f}, slope {direct[1]:.4f}")
print(f"sklearn: intercept {m.intercept_[0]:.4f}, slope {m.coef_[0][0]:.4f}")
```

Observed output:

```text
7 flights of 23 had distress; temperatures 53 to 81 F

== maximum likelihood (statsmodels) ==
intercept -1.208, slope per 10 F -2.322 (standard error 1.082); log-likelihood -10.158
  P(distress) at 31 F: 1.000
  P(distress) at 53 F: 0.939
  P(distress) at 66 F: 0.430
  P(distress) at 80 F: 0.028

== MAP: a Gaussian prior N(0, s^2) on the slope, none on the intercept ==
prior sd s    slope  P at 53 F  P at 31 F
       0.5   -0.646      0.552      0.836
       1.0   -1.291      0.767      0.983
       2.0   -1.863      0.886      0.998
       4.0   -2.171      0.925      0.999

== the penalty is the prior: sklearn against a direct minimisation (s = 1) ==
direct:  intercept -1.0013, slope -1.2914
sklearn: intercept -1.0013, slope -1.2914
```

![Distress against launch temperature for 23 flights with a maximum likelihood and a MAP logistic curve](images/challenger-fits.svg)

What the output shows.

- Maximum likelihood gives a slope of -2.322 per 10 F with a standard error of 1.082 (the slope is about 2 standard errors from zero), an intercept of -1.208 and a log-likelihood of -10.158. It puts the probability of distress at 0.939 at 53 F, 0.430 at 66 F and 0.028 at 80 F.
- At 31 F it says 1.000. That is 22 degrees colder than the coldest flight in the data, so the number is an extrapolation of a curve, and the model cannot tell you whether the curve keeps its shape there. A prior does not fix that: the MAP curve with a prior standard deviation of 1 says 0.983 at 31 F, and with 0.5 it says 0.836, but they are different answers made by a different assumption, not more information about cold launches.
- The prior shrinks the slope: -2.322 with no prior, -2.171, -1.863, -1.291 and -0.646 for prior standard deviations of 4, 2, 1 and 0.5. A tighter prior means a flatter curve.
- The last block shows that scikit-learn's L2 penalty is the Gaussian prior: minimising the negative log posterior directly gives intercept -1.0013 and slope -1.2914, and so does `LogisticRegression` with `alpha` set to 1 divided by the prior variance, with no penalty on the intercept.

### When the Likelihood Has No Maximum

Complete separation breaks maximum likelihood. Take binary logistic regression:

Take binary logistic regression:

$$P(y_i = 1 \mid \mathbf{x}_i, \mathbf{w}) = \sigma(\mathbf{w}^\top \mathbf{x}_i) = \frac{1}{1 + \exp(-\mathbf{w}^\top \mathbf{x}_i)}$$

The log-likelihood for $N$ observations is:
$$\ell(\mathbf{w}) = \sum_{i=1}^N \left[ y_i \ln \sigma(\mathbf{w}^\top \mathbf{x}_i) + (1 - y_i) \ln(1 - \sigma(\mathbf{w}^\top \mathbf{x}_i)) \right]$$

Now suppose there exists a hyperplane separating the positive and negative training examples completely. That is, there exists a vector $\mathbf{w}^*$ such that:
$$\begin{cases}
{\mathbf{w}^*}^\top \mathbf{x}_i > 0 & \text{for all } i \text{ where } y_i = 1 \\
{\mathbf{w}^*}^\top \mathbf{x}_i < 0 & \text{for all } i \text{ where } y_i = 0
\end{cases}$$

Consider scaling this separating vector by an arbitrary positive scalar $\alpha > 0$: $\mathbf{w} = \alpha \mathbf{w}^*$. As $\alpha \to \infty$:
- For $y_i = 1$: $\mathbf{w}^\top \mathbf{x}_i = \alpha ({\mathbf{w}^*}^\top \mathbf{x}_i) \to +\infty \implies \sigma(\mathbf{w}^\top \mathbf{x}_i) \to 1.0 \implies \ln \sigma(\mathbf{w}^\top \mathbf{x}_i) \to 0$.
- For $y_i = 0$: $\mathbf{w}^\top \mathbf{x}_i = \alpha ({\mathbf{w}^*}^\top \mathbf{x}_i) \to -\infty \implies \sigma(\mathbf{w}^\top \mathbf{x}_i) \to 0.0 \implies 1 - \sigma(\mathbf{w}^\top \mathbf{x}_i) \to 1.0 \implies \ln(1 - \sigma) \to 0$.

Therefore, as $\alpha \to \infty$:
$$\lim_{\alpha \to \infty} \ell(\alpha \mathbf{w}^*) = 0$$

Because the log-likelihood is strictly negative for any finite weights predicting probabilities strictly between 0 and 1, the supremum of $\ell(\mathbf{w})$ is $0$, achieved **only at $\|\mathbf{w}\| \to \infty$**.

On real data this is easy to produce. The iris measurements of setosa and versicolor are separated by petal length: setosa 1.0 to 1.9 cm, versicolor 3.0 to 5.1 cm.

```python
"""Workflow 2: when the likelihood has no maximum. Iris, setosa against versicolor, on petal length: the classes are completely separated, so the
log-likelihood keeps rising as the slope grows. A prior stops it."""
import warnings

import numpy as np
import statsmodels.api as sm
from sklearn.datasets import load_iris
from sklearn.linear_model import LogisticRegression

iris = load_iris()
mask = iris.target < 2
x = iris.data[mask, 2]  # petal length in cm
y = iris.target[mask].astype(float)
print(f"petal length, setosa {x[y == 0].min():.1f} to {x[y == 0].max():.1f} cm, versicolor {x[y == 1].min():.1f} to {x[y == 1].max():.1f} cm: a gap, so complete separation")

print()
print("== maximum likelihood (statsmodels) ==")
with warnings.catch_warnings(record=True) as caught:
    warnings.simplefilter("always")
    try:
        fit = sm.Logit(y, sm.add_constant(x)).fit(disp=0, maxiter=200)
        print(f"slope {fit.params[1]:.1f}, log-likelihood {fit.llf:.6f}, converged: {fit.mle_retvals['converged']}")
    except Exception as e:  # noqa: BLE001
        print(f"{type(e).__name__}: {e}")
print("warnings raised:", sorted({w.category.__name__ for w in caught}))

print()
print("== MAP with a Gaussian prior, as the prior gets wider (prior variance s^2 = C, penalty alpha = 1 / C) ==")
print(f"{'C':>10} {'slope':>10} {'log-likelihood':>15}")
for C in (0.01, 0.1, 1, 10, 100, 1000, 10000, 100000):
    m = LogisticRegression(alpha=1 / C, tol=1e-12, max_iter=100000).fit(x.reshape(-1, 1), y)
    z = m.intercept_[0] + m.coef_[0][0] * x
    ll = float(np.sum(y * z - np.logaddexp(0, z)))
    print(f"{C:>10g} {m.coef_[0][0]:>10.2f} {ll:>15.6f}")
```

Observed output:

```text
petal length, setosa 1.0 to 1.9 cm, versicolor 3.0 to 5.1 cm: a gap, so complete separation

== maximum likelihood (statsmodels) ==
slope 39.1, log-likelihood -0.000000, converged: False
warnings raised: ['ConvergenceWarning', 'PerfectSeparationWarning']

== MAP with a Gaussian prior, as the prior gets wider (prior variance s^2 = C, penalty alpha = 1 / C) ==
         C      slope  log-likelihood
      0.01       0.47      -42.195446
       0.1       1.49      -13.212032
         1       2.90       -2.989379
        10       4.75       -0.592534
       100       7.11       -0.102639
      1000       9.95       -0.015958
     10000      13.20       -0.002265
    100000      16.76       -0.000297
```

![MAP slope and log-likelihood as the prior variance grows, for completely separated classes](images/separation-slope.svg)

statsmodels raises a perfect-separation warning and stops at a slope of 39.1 with a log-likelihood of -0.000000 and `converged: False`: it has not found a maximum, it has run out of patience. The MAP fits show the same thing from the other side. As the prior variance grows from 0.01 to 100,000 the slope rises from 0.47 to 16.76 and the log-likelihood climbs from -42.195446 to -0.000297, never reaching 0. A bigger weight always fits a little better, so the answer is decided by the prior, not the data. That is the practical reason regularised logistic regression is the default: it always has an answer.

---

## 4. Practical Hands-On Verification Workflows (Python 3.13, NumPy 2.5, statsmodels 0.15, scikit-learn 1.10)

### Workflow 2: The Maximum-Likelihood Variance Is Biased Low

The MLE of a Gaussian variance divides by $n$. Derived in section 2; here it is simulated (simulated data, labelled as such). It uses the standard library only, so you can run it here.

```python
"""The maximum-likelihood variance of a Gaussian divides by n, and is biased low. Simulated data (labelled as such): samples of n numbers from a
normal distribution with true variance 1; the average of each estimator over 20,000 samples."""
import random

random.seed(0)
TRIALS = 20_000
print(f"{'n':>3} {'average of MLE (divide by n)':>30} {'average of divide by n-1':>26} {'theory (n-1)/n':>16}")
for n in (2, 5, 10, 30):
    mle = unbiased = 0.0
    for _ in range(TRIALS):
        xs = [random.gauss(0.0, 1.0) for _ in range(n)]
        mean = sum(xs) / n
        ss = sum((x - mean) ** 2 for x in xs)
        mle += ss / n
        unbiased += ss / (n - 1)
    print(f"{n:>3} {mle / TRIALS:>30.4f} {unbiased / TRIALS:>26.4f} {(n - 1) / n:>16.4f}")
```

Observed output:

```text
  n   average of MLE (divide by n)   average of divide by n-1   theory (n-1)/n
  2                         0.4931                     0.9862           0.5000
  5                         0.8006                     1.0007           0.8000
 10                         0.9020                     1.0023           0.9000
 30                         0.9658                     0.9991           0.9667
```

The average of the divide-by-$n$ estimator is 0.4931 for $n = 2$ and 0.8006 for $n = 5$ against the theoretical $(n - 1)/n$ of 0.5000 and 0.8000; dividing by $n - 1$ gives about 1 at every $n$ (0.9862, 1.0007, 1.0023, 0.9991). The bias fades with $n$ (0.9658 at 30), as the section 2 derivation says. MLE is not unbiased, only consistent.

### Workflow 3: MLE, Ridge and Lasso on Collinear Data

This is the program of the earlier version of the lesson, run again. The data is simulated: 50 training examples, 20 features, four non-zero true weights (3, -2.5, 1.8, -1.2), and feature 5 is built as 0.95 x feature 0 + 0.05 x feature 1 plus a little noise. The "MAP (Gaussian)" column is ridge with lambda = 2.5 and the "MAP (Laplace)" column is lasso with gamma = 5.0, both chosen by hand, not tuned.

```python
"""
Module 07: MLE vs MAP (Gaussian Ridge & Laplace Lasso) from Scratch.
Author: Backend Roadmap Curriculum
Requirements: pure Python, numpy
"""

import numpy as np

# 1. Deterministic synthetic data generator
np.random.seed(42)

N_train = 50       # Small sample size to emphasize estimation variance
D_features = 20    # 20 features total
N_test = 40

# Feature matrix X
X_train = np.random.randn(N_train, D_features)

# Introduce severe multicollinearity: column 5 is 95% feature 0 + 5% feature 1 + noise
X_train[:, 5] = 0.95 * X_train[:, 0] + 0.05 * X_train[:, 1] + np.random.randn(N_train) * 0.001

# True underlying sparse weights: only first 4 features have non-zero coefficients
true_weights = np.zeros(D_features)
true_weights[0] = 3.0
true_weights[1] = -2.5
true_weights[2] = 1.8
true_weights[3] = -1.2
# Features 4 to 19 have zero ground-truth influence

noise_std = 0.5
y_train = X_train @ true_weights + np.random.randn(N_train) * noise_std

# Independent test set with the exact same collinearity structure
X_test = np.random.randn(N_test, D_features)
X_test[:, 5] = 0.95 * X_test[:, 0] + 0.05 * X_test[:, 1] + np.random.randn(N_test) * 0.001
y_test = X_test @ true_weights + np.random.randn(N_test) * noise_std


# 2. Estimator 1: Pure Maximum Likelihood Estimation (OLS)
def fit_mle(X: np.ndarray, y: np.ndarray) -> np.ndarray:
    """
    Solves w_MLE = (X^T X)^(-1) X^T y.
    Under collinearity, X^T X is ill-conditioned.
    """
    XtX = X.T @ X
    Xty = X.T @ y
    # np.linalg.solve is numerically superior to inverting directly
    return np.linalg.solve(XtX, Xty)


# 3. Estimator 2: MAP with Gaussian Prior (Ridge Regression)
def fit_map_gaussian(X: np.ndarray, y: np.ndarray, lambda_reg: float) -> np.ndarray:
    """
    Solves w_MAP = (X^T X + lambda * I)^(-1) X^T y.
    Prior: w ~ N(0, tau^2 * I), where lambda = sigma^2 / tau^2.
    """
    D = X.shape[1]
    XtX = X.T @ X
    Xty = X.T @ y
    regularized_matrix = XtX + lambda_reg * np.eye(D)
    return np.linalg.solve(regularized_matrix, Xty)


# 4. Estimator 3: MAP with Laplace Prior (Lasso via Coordinate Descent)
def soft_threshold(z: float, gamma: float) -> float:
    """
    Soft-thresholding operator S_gamma(z):
    S_gamma(z) = sign(z) * max(|z| - gamma, 0)
    """
    return np.sign(z) * np.maximum(np.abs(z) - gamma, 0.0)


def fit_map_laplace(
    X: np.ndarray,
    y: np.ndarray,
    gamma_reg: float,
    max_iter: int = 1000,
    tol: float = 1e-6
) -> np.ndarray:
    """
    Solves min ||y - Xw||_2^2 + gamma * ||w||_1 via cyclic coordinate descent.
    Prior: w_j ~ Laplace(0, b), where gamma = 2 * sigma^2 / b.
    """
    N, D = X.shape
    w = np.zeros(D)
    col_squared_norms = np.sum(X ** 2, axis=0)

    for iteration in range(max_iter):
        w_old = w.copy()
        for j in range(D):
            # Compute partial residual excluding feature j
            # r_j = y - sum_{k != j} X[:, k] * w[k]
            y_pred_without_j = X @ w - X[:, j] * w[j]
            r_j = y - y_pred_without_j
            
            # Correlation between feature j and partial residual
            rho_j = X[:, j] @ r_j
            
            # Coordinate-wise MAP update
            w[j] = soft_threshold(rho_j, gamma_reg) / col_squared_norms[j]

        # Convergence check
        if np.max(np.abs(w - w_old)) < tol:
            break

    return w


# 5. Fit all three estimators
w_mle = fit_mle(X_train, y_train)
w_map_gaussian = fit_map_gaussian(X_train, y_train, lambda_reg=2.5)
w_map_laplace = fit_map_laplace(X_train, y_train, gamma_reg=5.0)


# 6. Evaluation metrics
def compute_mse(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    return float(np.mean((y_true - y_pred) ** 2))


train_mse_mle = compute_mse(y_train, X_train @ w_mle)
test_mse_mle = compute_mse(y_test, X_test @ w_mle)

train_mse_gauss = compute_mse(y_train, X_train @ w_map_gaussian)
test_mse_gauss = compute_mse(y_test, X_test @ w_map_gaussian)

train_mse_laplace = compute_mse(y_train, X_train @ w_map_laplace)
test_mse_laplace = compute_mse(y_test, X_test @ w_map_laplace)

# 7. Print side-by-side terminal comparison
print("=" * 80)
print(f"{'Feature':<8} | {'Ground Truth':<12} | {'MLE (OLS)':<12} | {'MAP (Gaussian)':<15} | {'MAP (Laplace)':<15}")
print("=" * 80)
for j in range(8):  # inspect first 8 features
    print(f"w[{j:<2d}]    | {true_weights[j]:12.4f} | {w_mle[j]:12.4f} | {w_map_gaussian[j]:15.4f} | {w_map_laplace[j]:15.4f}")
print("...")
print("-" * 80)
print(f"{'L2 Norm ||w||_2':<22} | {np.linalg.norm(w_mle):12.4f} | {np.linalg.norm(w_map_gaussian):15.4f} | {np.linalg.norm(w_map_laplace):15.4f}")
print(f"{'L1 Norm ||w||_1':<22} | {np.sum(np.abs(w_mle)):12.4f} | {np.sum(np.abs(w_map_gaussian)):15.4f} | {np.sum(np.abs(w_map_laplace)):15.4f}")
print(f"{'Sparsity (Zero Weights)':<22} | {np.sum(np.abs(w_mle) < 1e-4):12d} | {np.sum(np.abs(w_map_gaussian) < 1e-4):15d} | {np.sum(np.abs(w_map_laplace) < 1e-4):15d}")
print("-" * 80)
print(f"{'Train MSE':<22} | {train_mse_mle:12.4f} | {train_mse_gauss:15.4f} | {train_mse_laplace:15.4f}")
print(f"{'Test MSE':<22} | {test_mse_mle:12.4f} | {test_mse_gauss:15.4f} | {test_mse_laplace:15.4f}")
print("=" * 80)
```

Observed output:

```text
================================================================================
Feature  | Ground Truth | MLE (OLS)    | MAP (Gaussian)  | MAP (Laplace)  
================================================================================
w[0 ]    |       3.0000 |      -8.4866 |          1.6078 |          2.8835
w[1 ]    |      -2.5000 |      -3.1661 |         -2.4175 |         -2.3352
w[2 ]    |       1.8000 |       1.7745 |          1.6685 |          1.6920
w[3 ]    |      -1.2000 |      -1.1165 |         -1.0203 |         -1.0172
w[4 ]    |       0.0000 |      -0.0893 |         -0.0465 |         -0.0000
w[5 ]    |       0.0000 |      12.1367 |          1.4074 |          0.0000
w[6 ]    |       0.0000 |      -0.1284 |         -0.0858 |         -0.0000
w[7 ]    |       0.0000 |       0.1434 |          0.0953 |          0.0000
...
--------------------------------------------------------------------------------
L2 Norm ||w||_2        |      15.2929 |          3.7837 |          4.2030
L1 Norm ||w||_1        |      27.9340 |          9.0240 |          7.9429
Sparsity (Zero Weights) |            0 |               0 |              15
--------------------------------------------------------------------------------
Train MSE              |       0.1352 |          0.1833 |          0.2497
Test MSE               |       0.2909 |          0.3768 |          0.3346
================================================================================
```

![True weights and three estimates for 8 of 20 features when two features are nearly copies](images/collinear-weights.svg)

What the output shows, and a correction. The earlier version printed output that this program does not produce, and its commentary claimed things the real run does not support. The real run:

1. **Maximum likelihood splits a weight across two copies.** Feature 5 is almost feature 0, so the data cannot tell them apart: the weights are -8.4866 on feature 0 (true value 3) and 12.1367 on feature 5 (true value 0), cancelling each other. The L2 norm of the weights is 15.2929, against 3.7837 for ridge and 4.2030 for lasso.
2. **Ridge shares the weight:** 1.6078 on feature 0 and 1.4074 on feature 5, the two summing to about the true 3. It does not set anything to zero.
3. **Lasso zeroes 15 of the 20 weights** (the count line). The true model has 16 zeros, so one irrelevant weight survives: it did not recover the exact sparsity pattern. It puts 2.8835 on feature 0 and 0.0 on feature 5.
4. **The test error did not improve.** On 40 test examples built with the same collinearity, the test MSE is 0.2909 for maximum likelihood, 0.3768 for ridge and 0.3346 for lasso, so on this one draw the unregularised fit predicted best, although its weights are far from the truth. Collinear weights hurt when the collinearity breaks at prediction time, or when you read the weights as effects; they need not hurt predictions that keep the same structure. One simulation proves little; the shrinkage in the weights is the robust result.

---

## 5. Exercises and Independent Challenge

### Practical Exercises

1. **MLE by hand.** For the 19 warm flights with 3 distress, what is the MLE, and what is the MAP with a Beta(2, 2) prior? Check against the table.
2. **Choose a prior.** You believe distress after cold launches is at most 90% likely. Roughly which Beta($a$, $b$) with $a = b$ would put the MAP for 4 of 4 below 0.9?
3. **Read the slope.** In the logistic fit the MLE slope is -2.322 per 10 F. By what factor do the odds of distress change for a 10 F colder launch?
4. **A flat prior.** What does a prior standard deviation of infinity do to the logistic fit?
5. **Why divide by n - 1?** Use the simulation.

<details><summary>Answers</summary>

1. MLE 3/19 = **0.158**; MAP (3 + 1)/(19 + 2) = 4/21 = **0.190**, as in the program and the lab.
2. The MAP is (4 + $a$ - 1)/(4 + 2$a$ - 2) = (3 + $a$)/(2 + 2$a$). Requiring it to be below 0.9 gives 3 + $a$ < 1.8 + 1.8$a$, so $a$ > 1.5. Beta(2, 2) is enough (0.833, as in the table); Beta(3, 3) gives 0.750.
3. Odds change by a factor of exp(2.322) = **10.2** for each 10 F colder (the slope is negative against temperature). The standard error of 1.082 makes that factor uncertain: from about 1.2 to 89 at two standard errors.
4. It removes the penalty: the MAP becomes the MLE (slope -2.322 here). With separated classes there would be no finite answer, as the separated iris example shows.
5. The divide-by-$n$ estimate averages 0.8006 for $n = 5$ where the truth is 1, so it is biased low by the factor $(n - 1)/n$; dividing by $n - 1$ removes the bias.

</details>

### Independent Challenge

An illustrative scenario (invented for this exercise, not a reported case): a click-through model has a feature "advertiser id" and one rare advertiser appears 20 times, all 20 clicked. Describe what unregularised logistic regression does with that weight, what you would see in the training logs, and two fixes.

<details><summary>Architectural Discussion</summary>

The likelihood increases forever as the weight grows (as in the iris run: a slope of 39.1 with no convergence), so the optimiser keeps pushing the weight until it stops for another reason; you would see a growing weight norm, a training loss approaching zero for those rows and a convergence warning. Fixes: an $L_2$ penalty (a Gaussian prior), with the strength chosen by cross-validation; merging rare ids into an "other" bucket; or smoothing the count with a Beta prior (the 4-of-4 table above).

</details>

### Conceptual and Calculation Drills

### Drill 1: MLE for the Bernoulli Distribution
Suppose you observe $N$ independent coin tosses $x_1, \dots, x_N \in \{0, 1\}$, where $k = \sum_{i=1}^N x_i$ is the number of heads.
1. Write down the likelihood function $L(p \mid \mathcal{D})$.
2. Derive the log-likelihood $\ell(p)$ and find the Maximum Likelihood Estimator $\hat{p}_{\text{MLE}}$.
3. Explain why this estimator fails catastrophically for small sample sizes (e.g. $N = 3, k = 3$).

<details><summary><strong>Solution and walkthrough</strong></summary>

**Step 1:** The probability mass function of a single Bernoulli trial is $P(x_i \mid p) = p^{x_i}(1 - p)^{1 - x_i}$.  
The likelihood for $N$ independent observations is:
$$L(p \mid \mathcal{D}) = \prod_{i=1}^N p^{x_i}(1 - p)^{1 - x_i} = p^{\sum x_i} (1 - p)^{N - \sum x_i} = p^k (1 - p)^{N - k}$$

**Step 2:** Compute the log-likelihood:
$$\ell(p) = \ln L(p) = k \ln(p) + (N - k)\ln(1 - p)$$

Differentiate with respect to $p$ and set to zero:
$$\frac{d\ell}{dp} = \frac{k}{p} - \frac{N - k}{1 - p} = 0 \implies k(1 - p) = (N - k)p \implies k - kp = Np - kp$$
$$k = Np \implies \hat{p}_{\text{MLE}} = \frac{k}{N}$$

**Step 3 (Catastrophic Small-Sample Behavior):** If we flip a newly minted coin 3 times and see 3 heads ($N = 3, k = 3$), the MLE estimate is $\hat{p}_{\text{MLE}} = \frac{3}{3} = 1.0$. The model assigns **zero probability** to ever seeing tails in the future! If a downstream system encounters tails, $-\ln(0) = \infty$, crashing the pipeline.

</details>

---

### Drill 2: Resolving Zero-Probability via MAP with a Beta Prior
Using the same coin toss setting from Drill 1, assume a Bayesian prior $p \sim \text{Beta}(\alpha, \beta)$:
$$p(p) \propto p^{\alpha - 1}(1 - p)^{\beta - 1}$$
where $\alpha > 1, \beta > 1$ are pseudo-counts of previously observed heads and tails.

1. Write the log-posterior $\ln p(p \mid \mathcal{D})$.
2. Derive the MAP estimator $\hat{p}_{\text{MAP}}$.
3. Show how setting $\alpha = 2, \beta = 2$ (Laplace's rule of succession) prevents the zero-probability failure.

<details><summary><strong>Solution and walkthrough</strong></summary>

**Step 1:** The posterior is:
$$p(p \mid \mathcal{D}) \propto p(\mathcal{D} \mid p) p(p) = \left[ p^k (1 - p)^{N - k} \right] \cdot \left[ p^{\alpha - 1} (1 - p)^{\beta - 1} \right] = p^{k + \alpha - 1} (1 - p)^{N - k + \beta - 1}$$

Taking the logarithm:
$$\ln p(p \mid \mathcal{D}) = (k + \alpha - 1)\ln(p) + (N - k + \beta - 1)\ln(1 - p) + \text{constant}$$

**Step 2:** Differentiate with respect to $p$ and equate to zero:
$$\frac{d \ln p(p \mid \mathcal{D})}{dp} = \frac{k + \alpha - 1}{p} - \frac{N - k + \beta - 1}{1 - p} = 0$$
$$(k + \alpha - 1)(1 - p) = (N - k + \beta - 1)p$$
$$(k + \alpha - 1) = (N + \alpha + \beta - 2)p$$
$$\hat{p}_{\text{MAP}} = \frac{k + \alpha - 1}{N + \alpha + \beta - 2}$$

**Step 3:** Under $N = 3, k = 3$ with $\alpha = 2, \beta = 2$:
$$\hat{p}_{\text{MAP}} = \frac{3 + 2 - 1}{3 + 2 + 2 - 2} = \frac{4}{5} = 0.80$$

Instead of claiming tails is impossible ($p = 1.0$), MAP smooths the estimate to $0.80$, keeping the probability bounded away from $0$ and $1$.

</details>

---

### Drill 3: Numerical Condition Number of Ridge vs. OLS
Given an empirical correlation matrix with severe collinearity:
$$X^\top X = \begin{bmatrix} 1.0 & 0.999 \\ 0.999 & 1.0 \end{bmatrix}$$
1. Compute the eigenvalues and condition number $\kappa = \frac{\lambda_{\max}}{\lambda_{\min}}$ of $X^\top X$.
2. Add a Gaussian MAP Ridge penalty $\lambda = 0.05 I$. Compute the new condition number.

<details><summary><strong>Solution and walkthrough</strong></summary>

**Step 1:** The eigenvalues of a $2 \times 2$ symmetric matrix $\begin{bmatrix} a & b \\ b & a \end{bmatrix}$ are:
$$\lambda_1 = a + b = 1.0 + 0.999 = 1.999$$
$$\lambda_2 = a - b = 1.0 - 0.999 = 0.001$$

The condition number of unregularized MLE is:
$$\kappa(X^\top X) = \frac{\lambda_1}{\lambda_2} = \frac{1.999}{0.001} = 1,999$$
The condition number is a worst-case bound on how much a relative error in the input can be amplified in the solved weights (here by up to nearly $2,000$ times), not a forecast of what will happen.

**Step 2:** Adding $\lambda I = 0.05 I$ shifts every eigenvalue up by $0.05$:
$$\lambda_1' = 1.999 + 0.05 = 2.049$$
$$\lambda_2' = 0.001 + 0.05 = 0.051$$

The new condition number under MAP Ridge estimation is:
$$\kappa(X^\top X + 0.05 I) = \frac{2.049}{0.051} \approx 40.17$$

The condition number improves by a factor of nearly **$50\times$**, completely restoring numerical stability.

</details>

---

## 6. Common Mistakes and Troubleshooting

| Symptom | Cause | Fix |
| :--- | :--- | :--- |
| An estimated probability of exactly 0 or 1 | Maximum likelihood on a small count (4 of 4 gave 1.000) | Add a prior or pseudo-counts: Beta(2, 2) gave 0.833 |
| Weights grow without bound, a convergence warning | The classes are completely separated | A penalty (Gaussian prior), more data, or fewer rare features |
| Weights of opposite sign and large size on two similar features | Collinearity: the data cannot split the effect | Ridge, or drop one feature; do not read the weights as effects |
| A likelihood evaluates to 0.0 | A product of many small probabilities underflows | Sum log-probabilities |
| The intercept is shrunk towards zero | The penalty was applied to the bias column | Leave the intercept out of the penalty, as `LogisticRegression` does |
| "The prior fixed the extrapolation" | A prior sets a shape; it adds no data | State the assumption; at 31 F the answer ranged from 0.836 to 1.000 with the prior |
| The variance estimate is too small on small samples | The MLE divides by $n$ | Divide by $n - 1$ for an unbiased estimate |

---

## 7. Operational Validation Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: A conversion rate is 5 of 5 on a new page. What do you report?</strong></summary>

Not 100%. Report the count with an interval or a smoothed estimate: with a Beta(2, 2) prior the MAP is (5 + 1)/(5 + 2) = 0.857. Say how many visitors and what prior.

</details>

<details><summary><strong>Checkpoint 2: Your logistic regression fit warns about perfect separation. What do you do?</strong></summary>

Look for a feature that leaks the label or a category seen once; if the separation is real, regularise (L2 penalty with the strength chosen by cross-validation) so the weights stay finite, and do not trust the unpenalised standard errors.

</details>

### Checkpoint Quiz

1. What does maximum likelihood choose?
2. How does MAP differ from it, and when do they agree?
3. Which prior on the weights gives $L_2$ regularisation, and which gives $L_1$?
4. Why are log-probabilities summed instead of multiplying probabilities?
5. In the lab, what happens to the MAP for 4 of 4 as the prior strength grows?

<details><summary>Answers</summary>

1. The parameter value that makes the observed data most probable.
2. MAP maximises likelihood times prior, so it is the MLE pulled towards the prior's peak. They agree under a flat prior, or when the data swamps the prior.
3. A zero-mean Gaussian prior gives the $L_2$ (ridge) penalty; a Laplace prior gives $L_1$ (lasso).
4. The product of many probabilities underflows (2,000 of them gave 0.0) while the sum of logs is stable (-1346.02), and the maximum is in the same place.
5. It moves from 1.000 (no prior) to 0.833, 0.750, 0.667 and 0.591 for priors worth 2, 4, 8 and 18 imaginary trials, towards the prior's mean of 0.5.

</details>

---

## 8. Interview Practice

> [!interview]
> Show that minimising the squared error is maximum likelihood under Gaussian noise, and that ridge regression is MAP.

<details><summary>What a strong answer covers</summary>

- With $y = \mathbf{w}^\top x + \varepsilon$, $\varepsilon \sim \mathcal{N}(0, \sigma^2)$, the log-likelihood is a constant minus the sum of squared errors over $2\sigma^2$, so maximising it is least squares.
- A prior $\mathbf{w} \sim \mathcal{N}(0, \tau^2 I)$ adds $-\|\mathbf{w}\|^2 / 2\tau^2$ to the log posterior: ridge with $\lambda = \sigma^2/\tau^2$. A Laplace prior gives the $L_1$ penalty.
- Mention that the intercept is normally left unpenalised, and that regularisation strength is chosen by cross-validation (not the prior you believe).

</details>

> [!interview]
> Your logistic regression's weight for one category keeps growing. Why, and what do you do?

<details><summary>What a strong answer covers</summary>

- Complete separation: the likelihood has no maximum, so the optimiser keeps increasing the weight (iris example: slope 39.1 and not converged).
- Fixes: a penalty (a prior), merging rare categories, more data; check for a label leak.
- Say that the unpenalised standard errors are meaningless in this state.

</details>

> [!interview]
> A prior is "just a regulariser". What does that miss?

<details><summary>What a strong answer covers</summary>

- A prior is also a statement about the world that you can check: the Beta(2, 2) example moved 4 of 4 to 0.833, and a different prior would move it elsewhere.
- Its influence fades with data (0.976 at 40 of 40 under the same prior), which is the property you want.
- It does not add information about regions with no data (the 31 F extrapolation).

</details>

---

## Further Reading and Sources

- [UCI Machine Learning Repository: Challenger USA Space Shuttle O-Ring](https://archive.ics.uci.edu/dataset/92/challenger+usa+space+shuttle+o+ring) — the 23 flights used in the lesson, with the description of the case and the papers that analysed it.
- Dalal, Fowlkes and Hoadley, "Risk Analysis of the Space Shuttle: Pre-Challenger Prediction of Failure", Journal of the American Statistical Association 84 (1989), 945-957 — the logistic analysis of temperature and O-ring failure (listed among the papers in the UCI description; the publisher site blocks automated link checks).
- [Wikipedia: Maximum likelihood estimation](https://en.wikipedia.org/wiki/Maximum_likelihood_estimation) and [Maximum a posteriori estimation](https://en.wikipedia.org/wiki/Maximum_a_posteriori_estimation) — definitions and the bias of the Gaussian variance estimate.
- Albert and Anderson, "On the Existence of Maximum Likelihood Estimates in Logistic Regression Models", Biometrika 71 (1984), 1-10 — the classic treatment of complete and quasi-complete separation (the publisher site blocks automated link checks).
- [scikit-learn: `LogisticRegression`](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.LogisticRegression.html) — the penalised objective used in Workflow 1.
- [statsmodels: `Logit`](https://www.statsmodels.org/stable/generated/statsmodels.discrete.discrete_model.Logit.html) — maximum likelihood logistic regression and its perfect-separation warning.
- [scikit-learn: toy datasets, iris](https://scikit-learn.org/stable/datasets/toy_dataset.html) — the data of the separation example.

---

## Cheat Sheet

> [!cheatsheet] MLE and MAP
> ### The moves
> - MLE of a rate: k / n. MAP with Beta(a, b): (k + a - 1) / (n + a + b - 2).
> - Log-likelihood, not likelihood: sum the logs.
> - `statsmodels.api.Logit(y, X).fit()` is maximum likelihood.
> - `LogisticRegression(alpha=1 / s**2)` is MAP with a N(0, s^2) prior; the intercept is not penalised.
> - Ridge is a Gaussian prior; lasso is a Laplace prior.
>
> ### Decide
> - Small counts: add a prior or pseudo-counts before reporting a rate.
> - Convergence or perfect-separation warning: penalise, do not raise `maxiter`.
> - Correlated features: read predictions, not individual weights.
> - Choose the penalty strength by cross-validation.
>
> ### Numbers worth remembering
> - 4 of 4 cold flights: MLE 1.000, MAP 0.833 (Beta(2, 2)), 0.591 (Beta(10, 10)).
> - 40 of 40 with Beta(2, 2): MAP 0.976.
> - Logistic MLE slope -2.322 per 10 F; MAP slope -1.291 at prior sd 1.
> - MLE variance averages 0.8006 for n = 5 (true value 1).
> - Separated iris: slope 39.1, not converged.
>
> ### Traps
> - A probability of exactly 1.000 from a handful of cases.
> - 2,000 probabilities multiplied: 0.0.
> - Opposite-signed large weights (-8.4866 and 12.1367) on near-copies.
> - A prior does not add data: 31 F gave 0.836 to 1.000 depending on the prior.
>
> ### Before you ship
> - [ ] Small-count estimates smoothed or reported with an interval.
> - [ ] Convergence flag checked.
> - [ ] Penalty strength chosen by cross-validation, intercept unpenalised.
> - [ ] Extrapolation beyond the data flagged.

## Next

Continue to **[Module 08: Information Theory: Entropy, KL Divergence, and Cross-Entropy](../08-information-theory-entropy-kl-and-cross-entropy/README.md)**, where the log-likelihood of this module turns out to be a cross-entropy.
