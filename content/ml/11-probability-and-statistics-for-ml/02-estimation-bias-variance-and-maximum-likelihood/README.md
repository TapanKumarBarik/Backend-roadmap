# Module 02: Estimation: Bias, Variance and Maximum Likelihood: Turning a Sample into a Good Guess

<!-- hero: hld -->
**Track 11: Probability & Statistics for ML · Lesson 3 of 9** · Prerequisites: [Module 00: From Samples to Populations](../00-from-samples-to-populations/README.md) and [Module 01: The Law of Large Numbers and the Central Limit Theorem](../01-the-law-of-large-numbers-and-the-central-limit-theorem/README.md)

> [!sixty]
> 1. **An estimator is judged over repeated samples, not one draw.** Its quality decomposes cleanly into $\text{MSE}(\hat{\theta}) = \text{Bias}(\hat{\theta})^2 + \text{Var}(\hat{\theta})$.
> 2. **Bessel's $n-1$ fixes variance bias, not standard deviation.** Dividing $\sum (x_i - \bar{x})^2$ by $n-1$ makes $s^2$ unbiased for $\sigma^2$, though $\sqrt{s^2}$ remains slightly biased low for $\sigma$.
> 3. **Biased estimators can beat unbiased ones.** Shrinkage (Ridge, James-Stein) trades a small intentional bias for a large drop in variance, lowering total MSE.
> 4. **MLE unifies ML loss functions.** Maximizing log-likelihood under Gaussian noise gives MSE loss; under Bernoulli labels it gives binary cross-entropy.
> 5. **Sample extrema are severely biased.** The sample maximum underestimates a population ceiling (the German Tank Problem), requiring $m + m/k - 1$ for an unbiased fix.

> **Prerequisites:** [Module 00: From Samples to Populations](../00-from-samples-to-populations/README.md) and [Module 01: The Law of Large Numbers and the Central Limit Theorem](../01-the-law-of-large-numbers-and-the-central-limit-theorem/README.md).  
> **Estimated Reading Time:** 45 minutes  
> **Target Audience:** Learners who compute numbers from samples (a mean, a rate, a variance, a model's weights) and want to know what makes such a number a good estimate, where the $n-1$ comes from, and where the loss functions of machine learning come from

> [!TIP]
> **The Golden Rule of Estimation:** **An estimator is a recipe, and a recipe is judged by how it behaves over many samples, not by the one answer you got.** Its bias is how far its average answer is from the truth, its variance is how much the answers scatter, and its mean squared error is the two together: $\text{MSE} = \text{bias}^2 + \text{variance}$. The best recipe is not always the unbiased one, and maximum likelihood is a principled way to build recipes that get better with data, not a promise about small samples.

## Roadmap

Every trained model weight, sample variance, and conversion rate is an *estimator*—a deterministic recipe applied to random data. Understanding how estimators trade off bias and variance explains both why `np.var` and `pandas.Series.var` disagree and where machine learning's core loss functions come from.

After this lecture you will be able to:
- Decompose Mean Squared Error into $\text{Bias}^2 + \text{Variance}$ and explain why unbiasedness is not always optimal.
- Derive why sample variance divides by $n - 1$ (Bessel's correction) and why MLE variance divides by $n$.
- Connect Maximum Likelihood Estimation (MLE) directly to squared error (Gaussian) and cross-entropy (Bernoulli).
- Correct extreme-value bias using the German Tank Problem estimator $m + m/k - 1$.

> [!key]
> Estimator performance is governed by $\text{MSE} = \text{Bias}^2 + \text{Variance}$; Maximum Likelihood yields consistent, asymptotically efficient estimators whose negative log-likelihoods form standard ML loss functions.

<!-- play: ml-ab-power-lab -->

---

## Why This Matters

Every number you compute from data is an **estimate** of something you cannot see: a sample mean estimates the population mean, a conversion rate estimates the true rate, a standard deviation estimates the true spread, and the weights of a trained model estimate the weights that would fit the whole population. Module 00 asked whether the sample was fair. Module 01 said how an average wobbles. This module asks the next question: **given a fair sample, which recipe should turn it into a number, and how do we compare recipes?**

Three things you will meet again and again come from this one idea:

- **The $n-1$ in the sample variance**, and why `np.var` and pandas' `.var()` disagree about it (Workflow 4).
- **The bias-variance tradeoff of machine learning.** The error of a model's prediction splits into the same two pieces, and regularisation (ridge, lasso, early stopping) is the deliberate purchase of a little bias for a lot less variance.
- **Maximum likelihood**, the recipe behind squared error for regression and cross-entropy for classification. When you minimise a loss, you are usually estimating a parameter by maximum likelihood, whether or not you said so.

There is also a practical trap: the **largest value in a sample is a poor estimate of the largest value in the population**. Every "worst case", "biggest customer" or "peak load" computed from a sample has this problem, and the classic case, estimating the size of an enemy's tank production from serial numbers, is the real case study below.

---

## 1. Architectural Mental Model: A Recipe and the Spread of Its Answers

> [!model]
> Think of an estimator as **a dart-throwing machine aimed at a bullseye ($\theta$)**: *bias* is how far the center of the dart cluster is from the bullseye, *variance* is how wide the cluster spreads, and *MSE* measures the average squared distance of every dart from the center. Sometimes tightening the spring (adding slight bias) pulls every dart much closer overall.

A population has a fixed, unknown value $\theta$ (a **parameter**: the true mean, the true rate, the true number of tanks). You draw a sample and apply a **recipe**, an **estimator** $\hat{\theta}$, which turns the sample into one number, the **estimate**. A different sample gives a different estimate, so the estimator has a whole distribution of answers, its **sampling distribution**. Everything in this module is a statement about that distribution.

**Step 1: From Population to Sampling Distribution**

```mermaid
flowchart TD
    A["Population<br/>fixed true value theta"] --> B["Draw a sample"]
    B --> C["Apply the estimator<br/>a recipe with one number out"]
    C --> D["One estimate<br/>the only thing you ever see"]
    C -->|"repeat with new samples"| E["Sampling distribution<br/>of the estimate"]
```

**Step 2: Bias, Variance, and Mean Squared Error**

```mermaid
flowchart TD
    E["Sampling distribution<br/>of the estimate"] --> F["Its centre minus truth<br/>is the bias"]
    E --> G["Its width<br/>is the variance"]
    F --> H["MSE = bias squared + variance"]
    G --> H
```

### Bias, Variance and Mean Squared Error

| Word | Meaning | Formula |
| :--- | :--- | :--- |
| **Estimator** | The recipe: a function of the sample | $\hat{\theta} = g(X_1, \dots, X_n)$ |
| **Estimate** | The number the recipe gave on *your* sample | one value of $\hat{\theta}$ |
| **Bias** | How far the average answer is from the truth | $E[\hat{\theta}] - \theta$ |
| **Variance** | How much the answers scatter around their own average | $E\bigl[(\hat{\theta} - E[\hat{\theta}])^2\bigr]$ |
| **Mean squared error** | The average squared miss: bias and scatter together | $E\bigl[(\hat{\theta} - \theta)^2\bigr]$ |
| **Unbiased** | The bias is exactly zero for every sample size | $E[\hat{\theta}] = \theta$ |
| **Consistent** | The estimate approaches the truth as $n$ grows | $\hat{\theta}_n \to \theta$ |

The two pieces add up exactly. Write $\hat{\theta} - \theta = (\hat{\theta} - E[\hat{\theta}]) + (E[\hat{\theta}] - \theta)$, square it, and take the average: the cross term vanishes because $E[\hat{\theta} - E[\hat{\theta}]] = 0$, leaving

$$\underbrace{E\bigl[(\hat{\theta} - \theta)^2\bigr]}_{\text{MSE}} \;=\; \underbrace{\bigl(E[\hat{\theta}] - \theta\bigr)^2}_{\text{bias}^2} \;+\; \underbrace{E\bigl[(\hat{\theta} - E[\hat{\theta}])^2\bigr]}_{\text{variance}}$$

The square root of the MSE (the **RMSE**) is the typical size of a miss, in the units of the quantity. A small bias with a large variance and a large bias with a small variance can have the same MSE, which is why neither word alone says whether an estimator is good.

### Why the Sample Variance Divides by $n-1$

Take the sum of squared distances from the **sample** mean, $SS = \sum (x_i - \bar{x})^2$. The sample mean is, by construction, the point closest to the sample, so the sample sits closer to $\bar{x}$ than to the true mean $\mu$:

$$\sum (x_i - \bar{x})^2 \;=\; \sum (x_i - \mu)^2 \;-\; n(\bar{x} - \mu)^2$$

Take the average of each side. The first term is $n\sigma^2$. The second is $n \times \text{Var}(\bar{x}) = n \times \sigma^2/n = \sigma^2$. So

$$E[SS] = (n-1)\,\sigma^2 \qquad\Longrightarrow\qquad E\!\left[\frac{SS}{n-1}\right] = \sigma^2, \qquad E\!\left[\frac{SS}{n}\right] = \frac{n-1}{n}\,\sigma^2$$

Dividing by $n$ **understates** the variance by a factor $(n-1)/n$, and dividing by $n-1$ removes the bias. For $n = 5$ the understatement is 20%; for $n = 1000$ it is 0.1%, which is why the difference only matters for small samples. The correction is called **Bessel's correction**.

Unbiased does not mean best. For normal data, dividing by $n+1$ has the smallest MSE of all divisors, because it trades a small bias for a larger drop in scatter (the program in section 4 shows all three). The Wikipedia article on mean squared error states this result and calls the $n+1$ divisor a *shrinkage estimator*.

### Consistency: A Bias That Vanishes Is Often Acceptable

An estimator is **consistent** if it approaches the truth as $n$ grows. Most biased recipes you will use are consistent: the divisor-$n$ variance has bias $-\sigma^2/n$, which disappears. Bias that does **not** vanish is the dangerous kind: a biased sample (Module 00) gives the same wrong answer at any size.

### Maximum Likelihood: Choose the Parameter That Makes the Data Most Probable

Suppose a model says how likely each observation is for a given parameter: $f(x, \theta)$. For independent observations the probability of the whole data set is the product, called the **likelihood** when read as a function of $\theta$ with the data held fixed:

$$L(\theta) = \prod_{i=1}^{n} f(x_i, \theta)$$

The **maximum likelihood estimate** is the $\theta$ at which $L$ is largest. Products are awkward, and the logarithm is increasing, so we maximise the **log-likelihood** $\ell(\theta) = \sum \log f(x_i, \theta)$ instead: same peak, a sum instead of a product.

**Step 1: Form the Log-Likelihood**

```mermaid
flowchart TD
    A["Data x1 to xn<br/>and model f(x, theta)"] --> B["Likelihood<br/>product of f(xi, theta)"]
    B --> C["Log-likelihood<br/>sum of log f(xi, theta)"]
```

**Step 2: Maximize and Read the Curvature**

```mermaid
flowchart TD
    C["Log-likelihood<br/>sum of log f(xi, theta)"] --> D["Find the theta<br/>where it peaks"]
    D --> E["The MLE<br/>theta-hat"]
    C --> F["Curvature at the peak<br/>gives the standard error"]
```

Worked cases, each from setting the derivative of $\ell$ to zero:

| Model | MLE | Is it unbiased? |
| :--- | :--- | :--- |
| Yes or no with probability $p$ | $\hat{p} = k/n$, the observed proportion | Yes |
| Normal with unknown mean | $\hat{\mu} = \bar{x}$ | Yes |
| Normal with unknown variance | $\hat{\sigma}^2 = SS/n$ | **No**: it understates by $(n-1)/n$ |
| Exponential waiting times with rate $\lambda$ | $\hat{\lambda} = n / \sum x_i = 1/\bar{x}$ | **No**: its average is $n\lambda/(n-1)$ |
| Uniform on $0$ to $N$ | $\hat{N} = m$, the largest value seen | **No**: always at or below $N$ |

The last row is the tank problem again: the maximum-likelihood estimate of the largest possible value is the largest value seen, which can never be above the truth. Maximum likelihood is not the same as unbiased.

**Why it is the default recipe.** Under regularity conditions the MLE is consistent, approaches a normal distribution, reaches the Cramér-Rao bound (no unbiased estimator has a smaller variance in the limit), and is **invariant**: the MLE of $g(\theta)$ is $g(\hat{\theta})$, so the MLE of a standard deviation is the square root of the MLE of the variance. It makes no promise for small samples; Wikipedia's article states that maximum-likelihood estimators "have no optimum properties for finite samples".

**Where machine-learning losses come from.** Training by minimising a loss is maximum likelihood for a model of the noise:

| If the model says | Maximising the likelihood is the same as minimising |
| :--- | :--- |
| the target is the prediction plus Gaussian noise of constant variance | the **squared error** (ordinary least squares) |
| the target is yes or no with a predicted probability | the **log loss** (binary cross-entropy) |
| the target is one of several classes with predicted probabilities | the **cross-entropy** |
| the target is the prediction plus Laplace noise | the **absolute error** |

So "which loss should I use?" is the question "what noise model do I believe?"

---

## 2. Systematic Reference and Comparison Grids

### Common Estimators and Their Bias

| Estimating | Recipe | Bias | Notes |
| :--- | :--- | :--- | :--- |
| Mean $\mu$ | $\bar{x}$ | 0 | variance $\sigma^2/n$ |
| Proportion $p$ | $k/n$ | 0 | variance $p(1-p)/n$ |
| Variance $\sigma^2$ | $SS/(n-1)$ | 0 | the default of pandas and most statistics software |
| Variance $\sigma^2$ | $SS/n$ | $-\sigma^2/n$ | the MLE for normal data, and the default of `np.var` |
| Variance $\sigma^2$, normal data | $SS/(n+1)$ | $-2\sigma^2/(n+1)$ | smallest MSE for normal data |
| Standard deviation $\sigma$ | $\sqrt{SS/(n-1)}$ | **negative** | $E[s] < \sigma$ (the square root is concave): for $n = 5$ and normal data, $E[s] = 0.940\,\sigma$ |
| Largest value $N$ among serial numbers $1..N$, $k$ seen | the largest seen, $m$ | $-(N-k)/(k+1)$ | always too low |
| Same | $m + m/k - 1$ | 0 | the largest plus the average gap between seen values |
| Rate $\lambda$ of an exponential | $n/\sum x_i$ (the MLE) | $+\lambda/(n-1)$ | too high, mostly for small $n$ |

### The Four Combinations of Bias and Variance

| | **Low variance** (answers cluster) | **High variance** (answers scatter) |
| :--- | :--- | :--- |
| **Low bias** (centred on the truth) | The goal: the corrected tank estimator with many serial numbers | Right on average, wrong each time: $2\times\text{mean}-1$ in the tank program, twice the spread of the best recipe |
| **High bias** (centred elsewhere) | A precise wrong answer: a huge sample from a skewed list (Module 00); more data does not help | The worst of both: a small, biased sample |

### What to Do About a Biased Estimator

> [!pitfall]
> **Conflating Unbiasedness with Minimum Error:** Insisting on zero bias can inflate variance dramatically—for example, $s^2$ with $n-1$ is unbiased for $\sigma^2$, yet dividing by $n+1$ actually achieves lower MSE for a Normal distribution's variance. Similarly, unregularized OLS is unbiased, whereas Ridge regression accepts slight bias to slash prediction MSE.

| Situation | Sign | What to do |
| :--- | :--- | :--- |
| The bias shrinks as $n$ grows (consistent) | The bias formula has an $n$ in the denominator | Usually nothing for large $n$; use the corrected recipe for small $n$ |
| The bias is an edge effect (a maximum or minimum) | The recipe is the largest or smallest value seen | Never report the sample extreme as the population extreme; correct it or report it as a bound |
| The bias comes from who is in the sample | The sample is not fair (Module 00) | No recipe fixes it; fix the sampling or model the selection |
| A little bias is bought on purpose | A regularised model or a shrinkage estimator | Choose the amount by validation, since the best amount depends on the unknown truth (see the challenge) |

---

## 3. Real Case Study: Estimating Tank Production from Serial Numbers

During the Second World War the Allies tried to estimate how many tanks Germany was producing each month. They used the serial numbers on captured or destroyed tanks: the numbers ran in sequence, so the largest serial number seen carried information about how many had been made. Wikipedia's article on the German tank problem and the 1947 paper it cites, Ruggles and Brodie, "An Empirical Approach to Economic Intelligence in World War II", *Journal of the American Statistical Association* 42(237):72 to 91, are the sources of everything in the table below. They are quoted, not re-derived.

| What | Detail |
| :--- | :--- |
| Where the numbers came from | "The serial numbers on captured or destroyed tanks", according to the article's history section |
| What was on the tanks | Serial numbers on the chassis, gearbox, engine and wheels. The page says the principal numbers used were **gearbox numbers**, because they "fell in two unbroken sequences" |
| The estimator | $\hat{N} = m\,(1 + 1/k) - 1$, with $m$ the largest serial number seen and $k$ the number of tanks seen. The page calls it the minimum-variance unbiased estimator and says the sample maximum alone is biased: it "will tend to underestimate" |
| Average over June 1940 to September 1942 | Intelligence estimate about **1,400** tanks a month. Statistical estimate **246** a month. German records found after the war: **245** a month |

| Month | Statistical estimate | Intelligence estimate | German records | Statistical vs records | Intelligence vs records |
| :--- | ---: | ---: | ---: | ---: | ---: |
| June 1940 | 169 | 1,000 | 122 | +38.5% | 8.2 times |
| June 1941 | 244 | 1,550 | 271 | -10.0% | 5.7 times |
| August 1942 | 327 | 1,550 | 342 | -4.4% | 4.5 times |

(The last two columns are computed from the first three, which are Wikipedia's table.)

**Step 1: From Serial Numbers to the Unbiased Estimate**

```mermaid
flowchart LR
    A["Captured tanks<br/>serial numbers"] --> B["m = max seen<br/>k = tanks seen"]
    B --> C["Estimate = m + m/k - 1<br/>max plus average gap"]
```

**Step 2: Monthly Output vs. Historical Records**

```mermaid
flowchart TD
    C["Estimate = m + m/k - 1"] --> D["Tanks made<br/>per month"]
    D --> E["Compared with German<br/>post-war records"]
```

### What to Take From It

1. **The naive answer is biased, and the fix is one line.** The largest number you have seen is a lower bound on the true largest, never an upper one. If $k$ numbers are spread through $1..N$, the gaps between them average $(m-k)/k$, so adding one average gap above the largest gives $m + (m-k)/k = m + m/k - 1$, the formula above. This is intuition for the formula, not a proof; the proof that it is unbiased with the smallest possible variance is in the Wikipedia article.
2. **The statistical estimate was noisy but not systematically off.** In the three months in the table it was 38.5% too high, 10.0% too low and 4.4% too low; over the whole period it averaged 246 against 245 in the records. Scatter that averages out is the signature of variance, and more tanks seen would shrink it. The page does not give the number of tanks behind each month, so section 4 shows what a sample of 10 does.
3. **The intelligence estimate was high every time, by a factor of 4.5 to 8.2.** An error that points the same way each month is the signature of bias, and averaging more months would not remove it. The page does not say why the intelligence figures were high, so this is a statement about the pattern, not the cause.
4. **The method rests on an assumption that is Module 00 again.** It works if the captured serial numbers are a random sample of the numbers that exist. If the tanks that were captured were mostly the newest, or mostly the oldest, the estimate would be biased in a way no formula could repair.

---

## 4. Bias, Variance and the Tank Problem, in Four Languages (`carousel`)

The program does **not** use real data. It uses a small fixed random generator (the state times 48271, modulo $2^{31}-1$, written out in every language so that all four draw the same numbers and print the same text). Experiment 1 is the tank problem: a factory made $N = 300$ tanks, we see $k = 10$ different serial numbers, and we apply three recipes (the largest number seen, $m + m/k - 1$, and $2\times\text{mean}-1$, which is also unbiased) to one sample and then to 5,000 samples, reporting each recipe's bias, spread and RMSE. Experiment 2 is the variance divisor: for 20,000 samples of $n = 5$ normal draws with true variance 1, divide the sum of squares by $n-1$, $n$ and $n+1$.

````carousel
```python
"""An estimator is a recipe, so judge it by many samples: how far its average is from the truth (bias), how much it
scatters (spread), and the two together (mean squared error).

Two experiments with a small fixed random generator (the same one in every language):
1. the German tank problem: a factory has made N = 300 tanks numbered 1 to 300; we see the serial numbers of
   K = 10 of them and want to estimate N, with three recipes;
2. the spread of a sample: the sum of squared distances from the sample mean, divided by n - 1, n or n + 1,
   for n = 5 draws from a normal distribution with variance 1.
"""
import math

MODULUS = 2_147_483_647
state = 246_813_579


def uniform():
    """The next number of a small, fixed random generator, strictly between 0 and 1."""
    global state
    state = state * 48271 % MODULUS
    return state / MODULUS


N, K, SAMPLES = 300, 10, 5_000


def serial_numbers():
    """The serial numbers of K different tanks, picked without replacement from 1..N, in increasing order."""
    seen = set()
    while len(seen) < K:
        seen.add(1 + int(N * uniform()))
    return sorted(seen)


recipes = [
    ("largest number seen, m", lambda s: s[-1]),
    ("m + m/k - 1", lambda s: s[-1] + s[-1] / K - 1),
    ("2 x mean - 1", lambda s: 2 * sum(s) / K - 1),
]

# 1. one sample, then 5,000 samples
one = serial_numbers()
print(f"the factory made N = {N} tanks; one sample of {K} serial numbers:")
print("  " + " ".join(str(v) for v in one))
for name, recipe in recipes:
    print(f"  {name:24s}: {recipe(one):7.2f}")

estimates = {name: [] for name, _ in recipes}
for _ in range(SAMPLES):
    sample = serial_numbers()
    for name, recipe in recipes:
        estimates[name].append(recipe(sample))
print(f"{SAMPLES} samples of {K}: the true value is {N}")
print(f"  {'recipe':24s}{'average':>9s}{'bias':>9s}{'spread':>9s}{'RMSE':>9s}   bias^2 + spread^2")
for name, _ in recipes:
    values = estimates[name]
    average = sum(values) / SAMPLES
    spread = math.sqrt(sum((v - average) ** 2 for v in values) / SAMPLES)
    rmse = math.sqrt(sum((v - N) ** 2 for v in values) / SAMPLES)
    bias = average - N
    print(f"  {name:24s}{average:9.2f}{bias:9.2f}{spread:9.2f}{rmse:9.2f}   {bias * bias + spread * spread:9.2f}")


# 2. dividing the sum of squares by n - 1, n or n + 1
def normal():
    """A standard normal draw by the Box-Muller method."""
    u1 = uniform()
    u2 = uniform()
    return math.sqrt(-2 * math.log(u1)) * math.cos(2 * math.pi * u2)


n, REPEATS = 5, 20_000
divisors = (("n-1", n - 1), ("n", n), ("n+1", n + 1))
sums_of_squares = []
for _ in range(REPEATS):
    values = [normal() for _ in range(n)]
    mean = sum(values) / n
    sums_of_squares.append(sum((v - mean) ** 2 for v in values))
print(f"{REPEATS} samples of {n} normal draws: the true variance is 1")
print(f"  {'divisor':>9s}{'average':>9s}{'bias':>9s}{'variance':>10s}{'MSE':>8s}")
for label, d in divisors:
    values = [ss / d for ss in sums_of_squares]
    average = sum(values) / REPEATS
    variance = sum((v - average) ** 2 for v in values) / REPEATS
    mse = sum((v - 1) ** 2 for v in values) / REPEATS
    print(f"  {label:>9s}{average:9.3f}{average - 1:9.3f}{variance:10.3f}{mse:8.3f}")
```

<!-- slide -->

```typescript
// An estimator is a recipe, so judge it by many samples: how far its average is from the truth (bias), how
// much it scatters (spread), and the two together (mean squared error). The same program as the Python tab,
// with a small fixed random generator so that every language draws the same numbers.
const MODULUS = 2_147_483_647;
let state = 246_813_579;

// The next number of a small, fixed random generator, strictly between 0 and 1.
function uniform(): number {
  state = (state * 48271) % MODULUS;
  return state / MODULUS;
}

const N = 300;
const K = 10;
const SAMPLES = 5_000;

// The serial numbers of K different tanks, picked without replacement from 1..N, in increasing order.
function serialNumbers(): number[] {
  const seen = new Set<number>();
  while (seen.size < K) seen.add(1 + Math.floor(N * uniform()));
  return [...seen].sort((a, b) => a - b);
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const recipes: [string, (s: number[]) => number][] = [
  ["largest number seen, m", (s) => s[s.length - 1]],
  ["m + m/k - 1", (s) => s[s.length - 1] + s[s.length - 1] / K - 1],
  ["2 x mean - 1", (s) => (2 * sum(s)) / K - 1],
];

// 1. one sample, then 5,000 samples
const one = serialNumbers();
console.log(`the factory made N = ${N} tanks; one sample of ${K} serial numbers:`);
console.log("  " + one.join(" "));
for (const [name, recipe] of recipes) console.log(`  ${name.padEnd(24)}: ${recipe(one).toFixed(2).padStart(7)}`);

const estimates = new Map<string, number[]>(recipes.map(([name]) => [name, []]));
for (let i = 0; i < SAMPLES; i++) {
  const sample = serialNumbers();
  for (const [name, recipe] of recipes) estimates.get(name)!.push(recipe(sample));
}
console.log(`${SAMPLES} samples of ${K}: the true value is ${N}`);
console.log(`  ${"recipe".padEnd(24)}${"average".padStart(9)}${"bias".padStart(9)}${"spread".padStart(9)}${"RMSE".padStart(9)}   bias^2 + spread^2`);
for (const [name] of recipes) {
  const values = estimates.get(name)!;
  const average = sum(values) / SAMPLES;
  const spread = Math.sqrt(sum(values.map((v) => (v - average) ** 2)) / SAMPLES);
  const rmse = Math.sqrt(sum(values.map((v) => (v - N) ** 2)) / SAMPLES);
  const bias = average - N;
  console.log(`  ${name.padEnd(24)}${average.toFixed(2).padStart(9)}${bias.toFixed(2).padStart(9)}` +
    `${spread.toFixed(2).padStart(9)}${rmse.toFixed(2).padStart(9)}   ${(bias * bias + spread * spread).toFixed(2).padStart(9)}`);
}

// 2. dividing the sum of squares by n - 1, n or n + 1
// A standard normal draw by the Box-Muller method.
function normal(): number {
  const u1 = uniform();
  const u2 = uniform();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

const n = 5;
const REPEATS = 20_000;
const divisors: [string, number][] = [["n-1", n - 1], ["n", n], ["n+1", n + 1]];
const sumsOfSquares: number[] = [];
for (let i = 0; i < REPEATS; i++) {
  const values = Array.from({ length: n }, () => normal());
  const mean = sum(values) / n;
  sumsOfSquares.push(sum(values.map((v) => (v - mean) ** 2)));
}
console.log(`${REPEATS} samples of ${n} normal draws: the true variance is 1`);
console.log(`  ${"divisor".padStart(9)}${"average".padStart(9)}${"bias".padStart(9)}${"variance".padStart(10)}${"MSE".padStart(8)}`);
for (const [label, d] of divisors) {
  const values = sumsOfSquares.map((ss) => ss / d);
  const average = sum(values) / REPEATS;
  const variance = sum(values.map((v) => (v - average) ** 2)) / REPEATS;
  const mse = sum(values.map((v) => (v - 1) ** 2)) / REPEATS;
  console.log(`  ${label.padStart(9)}${average.toFixed(3).padStart(9)}${(average - 1).toFixed(3).padStart(9)}` +
    `${variance.toFixed(3).padStart(10)}${mse.toFixed(3).padStart(8)}`);
}
```

<!-- slide -->

```go
// An estimator is a recipe, so judge it by many samples: how far its average is from the truth (bias), how
// much it scatters (spread), and the two together (mean squared error). The same program as the Python tab,
// with a small fixed random generator so that every language draws the same numbers.
package main

import (
	"fmt"
	"math"
	"sort"
	"strings"
)

const modulus int64 = 2147483647

var state int64 = 246813579

// uniform returns the next number of a small, fixed random generator, strictly between 0 and 1.
func uniform() float64 {
	state = state * 48271 % modulus
	return float64(state) / float64(modulus)
}

const (
	total   = 300 // N, the number of tanks the factory made
	k       = 10  // how many serial numbers we see
	samples = 5000
)

// serialNumbers returns the serial numbers of k different tanks, picked without replacement from 1..total, in increasing order.
func serialNumbers() []int {
	seen := map[int]bool{}
	for len(seen) < k {
		seen[1+int(total*uniform())] = true
	}
	out := make([]int, 0, k)
	for v := range seen {
		out = append(out, v)
	}
	sort.Ints(out)
	return out
}

func sum(xs []float64) float64 {
	s := 0.0
	for _, x := range xs {
		s += x
	}
	return s
}

func main() {
	type recipe struct {
		name string
		f    func(s []int) float64
	}
	recipes := []recipe{
		{"largest number seen, m", func(s []int) float64 { return float64(s[len(s)-1]) }},
		{"m + m/k - 1", func(s []int) float64 { m := float64(s[len(s)-1]); return m + m/k - 1 }},
		{"2 x mean - 1", func(s []int) float64 {
			t := 0
			for _, v := range s {
				t += v
			}
			return 2*float64(t)/k - 1
		}},
	}

	// 1. one sample, then 5,000 samples
	one := serialNumbers()
	words := make([]string, len(one))
	for i, v := range one {
		words[i] = fmt.Sprint(v)
	}
	fmt.Printf("the factory made N = %d tanks; one sample of %d serial numbers:\n", total, k)
	fmt.Println("  " + strings.Join(words, " "))
	for _, r := range recipes {
		fmt.Printf("  %-24s: %7.2f\n", r.name, r.f(one))
	}

	estimates := make([][]float64, len(recipes))
	for i := 0; i < samples; i++ {
		sample := serialNumbers()
		for j, r := range recipes {
			estimates[j] = append(estimates[j], r.f(sample))
		}
	}
	fmt.Printf("%d samples of %d: the true value is %d\n", samples, k, total)
	fmt.Printf("  %-24s%9s%9s%9s%9s   bias^2 + spread^2\n", "recipe", "average", "bias", "spread", "RMSE")
	for j, r := range recipes {
		values := estimates[j]
		average := sum(values) / samples
		squaresAround, squaresTruth := 0.0, 0.0
		for _, v := range values {
			squaresAround += (v - average) * (v - average)
			squaresTruth += (v - total) * (v - total)
		}
		spread := math.Sqrt(squaresAround / samples)
		rmse := math.Sqrt(squaresTruth / samples)
		bias := average - total
		fmt.Printf("  %-24s%9.2f%9.2f%9.2f%9.2f   %9.2f\n", r.name, average, bias, spread, rmse, bias*bias+spread*spread)
	}

	// 2. dividing the sum of squares by n - 1, n or n + 1
	normal := func() float64 { // a standard normal draw by the Box-Muller method
		u1 := uniform()
		u2 := uniform()
		return math.Sqrt(-2*math.Log(u1)) * math.Cos(2*math.Pi*u2)
	}
	const n = 5
	const repeats = 20000
	divisors := []struct {
		label string
		d     float64
	}{{"n-1", n - 1}, {"n", n}, {"n+1", n + 1}}
	sumsOfSquares := make([]float64, 0, repeats)
	for i := 0; i < repeats; i++ {
		values := make([]float64, n)
		for j := range values {
			values[j] = normal()
		}
		mean := sum(values) / n
		ss := 0.0
		for _, v := range values {
			ss += (v - mean) * (v - mean)
		}
		sumsOfSquares = append(sumsOfSquares, ss)
	}
	fmt.Printf("%d samples of %d normal draws: the true variance is 1\n", repeats, n)
	fmt.Printf("  %9s%9s%9s%10s%8s\n", "divisor", "average", "bias", "variance", "MSE")
	for _, dv := range divisors {
		values := make([]float64, repeats)
		for i, ss := range sumsOfSquares {
			values[i] = ss / dv.d
		}
		average := sum(values) / repeats
		variance, mse := 0.0, 0.0
		for _, v := range values {
			variance += (v - average) * (v - average)
			mse += (v - 1) * (v - 1)
		}
		fmt.Printf("  %9s%9.3f%9.3f%10.3f%8.3f\n", dv.label, average, average-1, variance/repeats, mse/repeats)
	}
}
```

<!-- slide -->

```csharp
// An estimator is a recipe, so judge it by many samples: how far its average is from the truth (bias), how
// much it scatters (spread), and the two together (mean squared error). The same program as the Python tab,
// with a small fixed random generator so that every language draws the same numbers.
using System;
using System.Collections.Generic;
using System.Linq;

const long Modulus = 2_147_483_647;
long state = 246_813_579;

// The next number of a small, fixed random generator, strictly between 0 and 1.
double Uniform()
{
    state = state * 48271 % Modulus;
    return (double)state / Modulus;
}

const int N = 300;
const int K = 10;
const int Samples = 5_000;

// The serial numbers of K different tanks, picked without replacement from 1..N, in increasing order.
List<int> SerialNumbers()
{
    var seen = new HashSet<int>();
    while (seen.Count < K) seen.Add(1 + (int)(N * Uniform()));
    return seen.OrderBy(v => v).ToList();
}

var recipes = new (string Name, Func<List<int>, double> Apply)[]
{
    ("largest number seen, m", s => s[^1]),
    ("m + m/k - 1", s => s[^1] + (double)s[^1] / K - 1),
    ("2 x mean - 1", s => 2.0 * s.Sum() / K - 1),
};

// 1. one sample, then 5,000 samples
var one = SerialNumbers();
Console.WriteLine($"the factory made N = {N} tanks; one sample of {K} serial numbers:");
Console.WriteLine("  " + string.Join(" ", one));
foreach (var (name, apply) in recipes) Console.WriteLine($"  {name,-24}: {apply(one),7:F2}");

var estimates = recipes.ToDictionary(r => r.Name, _ => new List<double>());
for (int i = 0; i < Samples; i++)
{
    var sample = SerialNumbers();
    foreach (var (name, apply) in recipes) estimates[name].Add(apply(sample));
}
Console.WriteLine($"{Samples} samples of {K}: the true value is {N}");
Console.WriteLine($"  {"recipe",-24}{"average",9}{"bias",9}{"spread",9}{"RMSE",9}   bias^2 + spread^2");
foreach (var (name, _) in recipes)
{
    var values = estimates[name];
    double average = values.Sum() / Samples;
    double spread = Math.Sqrt(values.Sum(v => (v - average) * (v - average)) / Samples);
    double rmse = Math.Sqrt(values.Sum(v => (v - N) * (v - N)) / Samples);
    double bias = average - N;
    Console.WriteLine($"  {name,-24}{average,9:F2}{bias,9:F2}{spread,9:F2}{rmse,9:F2}   {bias * bias + spread * spread,9:F2}");
}

// 2. dividing the sum of squares by n - 1, n or n + 1
// A standard normal draw by the Box-Muller method.
double Normal()
{
    double u1 = Uniform();
    double u2 = Uniform();
    return Math.Sqrt(-2 * Math.Log(u1)) * Math.Cos(2 * Math.PI * u2);
}

const int n = 5;
const int Repeats = 20_000;
var divisors = new (string Label, int D)[] { ("n-1", n - 1), ("n", n), ("n+1", n + 1) };
var sumsOfSquares = new List<double>();
for (int i = 0; i < Repeats; i++)
{
    var values = Enumerable.Range(0, n).Select(_ => Normal()).ToArray();
    double mean = values.Sum() / n;
    sumsOfSquares.Add(values.Sum(v => (v - mean) * (v - mean)));
}
Console.WriteLine($"{Repeats} samples of {n} normal draws: the true variance is 1");
Console.WriteLine($"  {"divisor",9}{"average",9}{"bias",9}{"variance",10}{"MSE",8}");
foreach (var (label, d) in divisors)
{
    var values = sumsOfSquares.Select(ss => ss / d).ToList();
    double average = values.Sum() / Repeats;
    double variance = values.Sum(v => (v - average) * (v - average)) / Repeats;
    double mse = values.Sum(v => (v - 1) * (v - 1)) / Repeats;
    Console.WriteLine($"  {label,9}{average,9:F3}{average - 1,9:F3}{variance,10:F3}{mse,8:F3}");
}
```
````

**Observed output (identical in Python 3.13.14, Node 24, Go 1.22 and .NET 10):**

```text
the factory made N = 300 tanks; one sample of 10 serial numbers:
  32 35 58 79 112 146 191 228 229 258
  largest number seen, m  :  258.00
  m + m/k - 1             :  282.80
  2 x mean - 1            :  272.60
5000 samples of 10: the true value is 300
  recipe                    average     bias   spread     RMSE   bias^2 + spread^2
  largest number seen, m     274.03   -25.97    24.00    35.36     1250.55
  m + m/k - 1                300.43     0.43    26.40    26.40      697.01
  2 x mean - 1               299.39    -0.61    53.53    53.53     2865.77
20000 samples of 5 normal draws: the true variance is 1
    divisor  average     bias  variance     MSE
        n-1    1.004    0.004     0.496   0.496
          n    0.803   -0.197     0.318   0.356
        n+1    0.669   -0.331     0.221   0.330
```

What to notice:

- **One sample cannot tell the recipes apart.** The ten serial numbers run up to 258. The three recipes answer 258, 282.80 and 272.60, and all three are below the true 300. You only learn how a recipe behaves by repeating the sampling.
- **The largest number seen is biased low.** Over 5,000 samples its average is 274.03, a bias of -25.97. The theory says the average of the largest of $k$ numbers drawn from $1..N$ is $k(N+1)/(k+1) = 273.64$, a bias of $-(N-k)/(k+1) = -26.36$.
- **Adding the average gap removes the bias.** The average of $m + m/k - 1$ is 300.43 (bias 0.43) and its spread is 26.40; the theory gives $\sqrt{(N-k)(N+1)/(k(k+2))} = 26.97$. All three recipes use the same 5,000 samples, so they miss theory together, by about 2%, which is what 5,000 samples can do.
- **Unbiased does not mean good.** $2\times\text{mean}-1$ is also unbiased (average 299.39), but its spread is **53.53**, twice that of the corrected maximum (theory: 53.94). Both are right on average and one is half as accurate.
- **A biased recipe can beat an unbiased one.** The plain largest number seen has an RMSE of 35.36, better than the unbiased $2\times\text{mean}-1$ at 53.53, because its spread (24.00) is so small. Only the corrected maximum, at 26.40, beats both.
- **The last column checks the identity.** Bias squared plus spread squared is 1250.55, 697.01 and 2865.77, whose square roots are the RMSE column (35.36, 26.40, 53.53).
- **For the sample variance, the unbiased divisor has the largest MSE.** The averages are 1.004, 0.803 and 0.669 (theory 1, 0.8 and 0.667), so only $n-1$ is unbiased. The MSEs are 0.496, 0.356 and 0.330, and the theory is $2/(n-1) = 0.5$, $(2n-1)/n^2 = 0.36$ and $2/(n+1) = 0.333$. Dividing by $n-1$ is chosen because it does not systematically understate the variance when the number is used in later formulas, not because it is the most accurate.

---

## 5. Practical Hands-On Verification Workflows (Python 3.13, NumPy 2.5.5, pandas 3.1.2)

### Workflow 1: The Tank Estimator as the Sample Grows

```python
# Workflow 1: the tank estimator as the sample grows. A factory made N = 10,000 tanks; we see k serial numbers.
# The sample maximum is biased low, the bias is k(N+1)/(k+1) - N, and the corrected estimator m + m/k - 1 has an
# error that shrinks like N/k, faster than the 1/sqrt(k) of an average.
import numpy as np
import pandas as pd

rng = np.random.default_rng(5)
N, SAMPLES = 10_000, 20_000
rows = []
for k in (2, 5, 10, 20, 40):
    draws = np.array([rng.choice(N, size=k, replace=False) + 1 for _ in range(SAMPLES)])
    m = draws.max(axis=1)
    corrected = m + m / k - 1
    rows.append({
        "k": k,
        "bias of m": (m - N).mean(),
        "theory": k * (N + 1) / (k + 1) - N,
        "bias of m+m/k-1": (corrected - N).mean(),
        "spread of it": corrected.std(),
        "theory spread": np.sqrt((N - k) * (N + 1) / (k * (k + 2))),
        "spread x k / N": corrected.std() * k / N,
    })
print(pd.DataFrame(rows).round(3).to_string(index=False))
```

**Observed Output:**

```text
 k  bias of m    theory  bias of m+m/k-1  spread of it  theory spread  spread x k / N
 2  -3331.571 -3332.667            1.643      3573.212       3535.357           0.715
 5  -1677.881 -1665.833          -14.457      1706.157       1689.970           0.853
10   -908.284  -908.182           -0.113       910.892        912.460           0.911
20   -478.764  -475.238           -3.702       476.242        476.278           0.952
40   -244.031  -242.927           -1.132       247.681        243.499           0.991
```

- **The bias of the largest number seen follows $k(N+1)/(k+1) - N$** at every $k$ (-3331.6 against -3332.7 at $k=2$; -244.0 against -242.9 at $k=40$). It shrinks as $k$ grows, but it never reaches zero.
- **The corrected estimator has no bias beyond noise.** Its largest average error is -14.5, at $k=5$ where the spread is 1,706. An average of 20,000 such estimates carries a noise of about $1{,}706/\sqrt{20{,}000} \approx 12$ of its own, so -14.5 is what chance produces; at $k=10$ the average error is -0.1.
- **Its error shrinks like $N/k$, not like $1/\sqrt{k}$.** The last column, spread times $k/N$, climbs from 0.72 to 0.99 (theory $\sqrt{k/(k+2)}$: 0.71 to 0.98), so it stays near 1: doubling the number of serial numbers **halves** the error. An average needs four times the data to halve its error. Estimating an endpoint, a maximum or a minimum, is easier in this way than estimating a mean.

### Workflow 2: The Exponential Rate, Maximum Likelihood and Its Bias

```python
# Workflow 2: the maximum-likelihood estimate of an exponential rate. Waiting times with rate 2 per minute (mean 0.5).
# The MLE is n / sum(x) = 1 / mean(x). Its average is n/(n-1) times too large; the constant c in c / sum(x) that
# removes the bias is n - 1, and the constant that gives the smallest mean squared error is n - 2.
import numpy as np
import pandas as pd

rng = np.random.default_rng(3)
RATE, SAMPLES = 2.0, 40_000
rows = []
for n in (3, 5, 10, 50, 500):
    total = rng.exponential(1 / RATE, size=(SAMPLES, n)).sum(axis=1)
    mle = n / total
    row = {"n": n, "MLE average / rate": mle.mean() / RATE, "theory n/(n-1)": n / (n - 1)}
    for label, c in (("c=n (MLE)", n), ("c=n-1 (unbiased)", n - 1), ("c=n-2 (least MSE)", n - 2)):
        row[label] = np.sqrt((((c / total) - RATE) ** 2).mean()) / RATE
    rows.append(row)
print("average of the MLE, and the RMSE divided by the true rate for the estimates c / sum(x):")
print(pd.DataFrame(rows).round(3).to_string(index=False))
```

**Observed Output:**

```text
average of the MLE, and the RMSE divided by the true rate for the estimates c / sum(x):
  n  MLE average / rate  theory n/(n-1)  c=n (MLE)  c=n-1 (unbiased)  c=n-2 (least MSE)
  3               1.500           1.500      1.590             1.006              0.709
  5               1.251           1.250      0.763             0.577              0.500
 10               1.108           1.111      0.404             0.350              0.331
 50               1.019           1.020      0.148             0.144              0.143
500               1.002           1.002      0.045             0.045              0.045
```

- **The MLE is too high on average by a factor $n/(n-1)$**: the average of the first column against the theory is 1.500 against 1.500 at $n=3$, 1.251 against 1.250 at $n=5$, and 1.019 against 1.020 at $n=50$. The bias is $\lambda/(n-1)$ and it vanishes as $n$ grows, so the MLE is consistent but biased.
- **At $n=3$ the three recipes are very different.** The typical error of the MLE is 1.59 times the rate itself, the unbiased recipe $(n-1)/\sum x_i$ is 1.006, and $(n-2)/\sum x_i$ is 0.709. The most accurate recipe is **biased downward**, as Wikipedia's article on the exponential distribution notes when it gives $(n-2)/\sum x_i$ as an approximate minimiser of the mean squared error.
- **By $n=50$ the recipes differ by under 4%, and at $n=500$ they are identical to three decimals.** Maximum likelihood is a recipe for samples that are large enough; for $n$ in single digits, check the bias.

### Workflow 3: The Likelihood Gets Sharper, and Its Curvature Is the Standard Error

```python
# Workflow 3: the likelihood of a conversion rate. 7 of 10, 70 of 100 and 700 of 1,000 visitors converted: the
# maximum-likelihood rate is 0.7 each time, but the peak of the log-likelihood gets sharper. Its curvature at the
# peak gives the standard error that statistics libraries print.
import numpy as np
import pandas as pd

grid = np.round(np.arange(0.01, 1.0, 0.01), 2)
rows = []
for n, converted in ((10, 7), (100, 70), (1_000, 700)):
    log_likelihood = converted * np.log(grid) + (n - converted) * np.log(1 - grid)
    peak = log_likelihood.argmax()
    h = 0.01
    curvature = (log_likelihood[peak + 1] - 2 * log_likelihood[peak] + log_likelihood[peak - 1]) / h**2
    p_hat = grid[peak]
    rows.append({
        "n": n,
        "MLE": p_hat,
        "log-lik at peak": log_likelihood[peak],
        "log-lik at 0.5": converted * np.log(0.5) + (n - converted) * np.log(0.5),
        "SE from curvature": 1 / np.sqrt(-curvature),
        "SE formula": np.sqrt(p_hat * (1 - p_hat) / n),
    })
print(pd.DataFrame(rows).round(4).to_string(index=False))
```

**Observed Output:**

```text
   n  MLE  log-lik at peak  log-lik at 0.5  SE from curvature  SE formula
  10  0.7          -6.1086         -6.9315             0.1449      0.1449
 100  0.7         -61.0864        -69.3147             0.0458      0.0458
1000  0.7        -610.8643       -693.1472             0.0145      0.0145
```

- **The peak is at 0.7 each time**: 7 of 10, 70 of 100 and 700 of 1,000 are all a 70% rate, so the three data sets have the same maximum-likelihood estimate.
- **The peak gets sharper.** The log-likelihood at the peak exceeds its value at 0.5 by 0.82, 8.23 and 82.28, growing in proportion to $n$: with more data, the rate 0.5 becomes less and less believable.
- **The curvature gives the standard error.** Minus the second derivative of the log-likelihood at the peak (found here by a finite difference on the grid) gives a standard error of 0.1449, 0.0458 and 0.0145, which equals $\sqrt{\hat{p}(1-\hat{p})/n}$ to four decimals. Software that fits a model by maximum likelihood typically reports its standard errors from this curvature, and each tenfold increase in $n$ divides them by about $\sqrt{10}$.

### Workflow 4: The Same Word, Two Answers

```python
# Workflow 4: the same word, two answers. NumPy divides the sum of squares by n (ddof=0); pandas divides by n - 1 (ddof=1).
import numpy as np
import pandas as pd

x = [2, 4, 4, 4, 5, 5, 7, 9]
s = pd.Series(x)
print("n =", len(x), " mean =", np.mean(x))
print("np.var(x)            =", round(np.var(x), 4), "   (divides by n)")
print("np.var(x, ddof=1)    =", round(np.var(x, ddof=1), 4), "   (divides by n - 1)")
print("pd.Series(x).var()   =", round(s.var(), 4), "   (divides by n - 1)")
print("np.std(x)            =", round(np.std(x), 4))
print("pd.Series(x).std()   =", round(s.std(), 4))
print("ratio of the two variances =", round(s.var() / np.var(x), 4), " = n/(n-1) =", round(len(x) / (len(x) - 1), 4))
```

**Observed Output:**

```text
n = 8  mean = 5.0
np.var(x)            = 4.0    (divides by n)
np.var(x, ddof=1)    = 4.5714    (divides by n - 1)
pd.Series(x).var()   = 4.5714    (divides by n - 1)
np.std(x)            = 2.0
pd.Series(x).std()   = 2.1381
ratio of the two variances = 1.1429  = n/(n-1) = 1.1429
```

- **`np.var` divides by $n$ and pandas divides by $n-1$.** The same eight numbers give 4.0 and 4.5714, a ratio of $n/(n-1) = 1.1429$; the standard deviations are 2.0 and 2.1381.
- **Neither is wrong, and they answer different questions.** 4.0 is the variance of these eight numbers as a whole population. 4.5714 is the estimate of the variance of the population they were sampled from. For a sample, which is almost always what you have, use $n-1$, and say it explicitly with `ddof=1` so the code does not depend on which library you are in.

---

## 6. Hands-On Exercises and Independent Challenge

### Practical Exercises

1. **A biased variance.** You compute $SS/n$ from samples of $n = 5$ from a population with variance 1. What is its average, and what is its bias?
2. **Tanks by hand.** You see the serial numbers 14, 61 and 130 ($k = 3$). Estimate $N$ with $m + m/k - 1$ and with $2\times\text{mean}-1$.
3. **An impossible estimate.** You see 3, 5 and 90. Compute both recipes. Which cannot be right, and why?
4. **Equal MSE, different estimators.** Estimator A has bias 3 and spread 4. Estimator B has bias 0 and spread 5. Compare their MSE. If you will average many independent copies of each, which do you prefer?
5. **A conversion rate.** 37 of 500 visitors convert. What is the maximum-likelihood rate, and its standard error from $\sqrt{\hat{p}(1-\hat{p})/n}$?
6. **Waiting times.** Three waits are 2, 5 and 3 minutes. Give the MLE of the rate, the unbiased estimate and the least-MSE estimate. Why do they differ so much?
7. **Which variance?** Your data are `[2, 4, 4, 4, 5, 5, 7, 9]`. `np.var` gives 4.0 and pandas gives 4.5714. Which do you report as the variance of the population the data came from?

<details><summary>Answers</summary>

1. The average is $(n-1)/n \times 1 = 0.8$, so the bias is $-0.2$: it understates the variance by 20%. (The program shows 0.803 and -0.197.)
2. $m = 130$, so $m + m/k - 1 = 130 + 43.33 - 1 = 172.33$. The mean is 68.33, so $2\times\text{mean}-1 = 135.67$. Both are above 130, and they disagree by 37, which is the kind of scatter a sample of three has.
3. $m + m/k - 1 = 90 + 30 - 1 = 119$. The mean is 32.67, so $2\times\text{mean}-1 = 64.33$, which is **below 90**: the factory cannot have made fewer than 64 tanks if serial number 90 exists. The unbiased-but-noisy recipe can give an answer that is impossible for the data in hand, one of the reasons the corrected maximum is preferred.
4. Both have MSE 25 ($3^2 + 4^2$ and $0 + 5^2$). Averaging 100 independent copies divides the spread by 10 but leaves the bias alone: A has MSE about $9 + 0.16 = 9.16$ and B has about $0.25$. For averaging, **B is far better**: variance averages away and bias does not.
5. $\hat{p} = 37/500 = 0.074$, and the standard error is $\sqrt{0.074 \times 0.926/500} = 0.0117$, so about 7.4% plus or minus 1.2 points (one standard error).
6. $n = 3$ and $\sum x = 10$. The MLE is $3/10 = 0.3$ per minute, the unbiased estimate is $2/10 = 0.2$ and the least-MSE estimate is $1/10 = 0.1$. They differ by a factor of three because $c/\sum x$ with $c = n, n-1, n-2$ changes a lot when $n$ is 3; at $n = 500$ the three constants are within 0.4% of each other.
7. The sample estimate, 4.5714 (`ddof=1`). The 4.0 is the variance of the eight numbers treated as the whole population, which they are not.

</details>

### Independent Challenge

A biased estimator can beat an unbiased one, and the amount of bias that is best depends on a truth you do not know. Estimate the mean $\mu$ of a normal distribution with standard deviation 3 from $n = 10$ draws using $c \times \bar{x}$ for several values of $c$ ($c = 1$ is the plain sample mean, which is unbiased; $c < 1$ shrinks it towards zero). Do it for $\mu = 1$ and for $\mu = 5$. Report the MSE for each $c$, find the best $c$ in each case, and use the result to explain why regularised models are tuned by validation rather than set once.

<details><summary>Architectural Discussion</summary>

A reference simulation (NumPy and pandas):

```python
# Independent challenge: a biased estimator can beat an unbiased one. Estimate the mean of N(mu, 3^2) from n = 10 draws
# with c * (sample mean), for several c. c = 1 is the plain sample mean (unbiased); c < 1 shrinks it towards zero.
import numpy as np
import pandas as pd

rng = np.random.default_rng(9)
n, SIGMA, SAMPLES = 10, 3.0, 100_000
rows = []
for mu in (1.0, 5.0):
    means = rng.normal(mu, SIGMA, size=(SAMPLES, n)).mean(axis=1)
    for c in (1.0, 0.8, 0.6, 0.5, 0.4):
        rows.append({"true mu": mu, "c": c, "bias": (c * means - mu).mean(), "MSE": ((c * means - mu) ** 2).mean(),
                     "theory MSE": c**2 * SIGMA**2 / n + (1 - c) ** 2 * mu**2})
table = pd.DataFrame(rows).round(3)
print(table.to_string(index=False))
for mu in (1.0, 5.0):
    best = mu**2 / (mu**2 + SIGMA**2 / n)
    print(f"mu = {mu}: the best c is mu^2 / (mu^2 + sigma^2/n) = {best:.3f}, with MSE {best * SIGMA**2 / n:.3f}")
```

```text
 true mu   c   bias   MSE  theory MSE
     1.0 1.0  0.001 0.901       0.900
     1.0 0.8 -0.200 0.616       0.616
     1.0 0.6 -0.400 0.484       0.484
     1.0 0.5 -0.500 0.475       0.475
     1.0 0.4 -0.600 0.504       0.504
     5.0 1.0 -0.009 0.901       0.900
     5.0 0.8 -1.007 1.591       1.576
     5.0 0.6 -2.005 4.346       4.324
     5.0 0.5 -2.504 6.497       6.475
     5.0 0.4 -3.004 9.165       9.144
mu = 1.0: the best c is mu^2 / (mu^2 + sigma^2/n) = 0.526, with MSE 0.474
mu = 5.0: the best c is mu^2 / (mu^2 + sigma^2/n) = 0.965, with MSE 0.869
```

- **The MSE of $c\bar{x}$ is $c^2\sigma^2/n + (1-c)^2\mu^2$**: the first term is the variance (the scatter shrinks with $c$) and the second is the squared bias (it grows as $c$ moves away from 1). The theory column matches the simulation to the third decimal.
- **When $\mu = 1$, shrinking helps a lot.** The plain mean has an MSE of 0.90. The best $c$, $\mu^2/(\mu^2 + \sigma^2/n) = 0.526$, brings it down to 0.474: a **biased** estimator with about half the MSE of the unbiased one.
- **When $\mu = 5$, the same shrinking is a disaster.** At $c = 0.5$ the MSE is 6.5, seven times the plain mean's 0.9, and the best $c$ is 0.965, almost no shrinkage.
- **You cannot compute the best $c$, because it contains the unknown $\mu$.** The same is true of the strength of ridge or lasso regularisation, early stopping or any other shrinkage: the right amount depends on the truth, so it is chosen by validation on held-out data. Shrinkage helps most where the signal is small compared with the noise.
- **This is the bias-variance tradeoff in its smallest form.** A known result, Stein's example (1955 to 1956), goes further: when three or more means are estimated at once, the ordinary estimator can be beaten on average by shrinking all of them together (the James-Stein estimator).
- **Your numbers will differ slightly** with another seed (100,000 samples per cell), but the shape of the table, and the fact that the best $c$ depends on $\mu$, should not.

</details>

---

## 7. Common Mistakes and Troubleshooting

- **Mixing up the estimator and the estimate.** The estimator is a recipe with a distribution of answers; the estimate is one number from one sample. Bias and variance belong to the recipe.
- **Judging bias from one sample.** You cannot see bias in a single estimate. You learn it from theory, from simulation with a known truth (as in this module), or from a check against a ground truth.
- **Believing unbiased means accurate.** $2\times\text{mean}-1$ is unbiased and half as accurate as the corrected maximum. An unbiased estimator can have a huge variance.
- **Believing biased means wrong.** The sample maximum, the MLE of an exponential rate and every regularised model are biased on purpose or by nature, and are often the better choice by MSE.
- **Reporting the largest value seen as the largest value there is.** A sample extreme understates the population extreme. Correct it (the tank formula needs consecutive numbers drawn at random) or say "at least".
- **Not knowing which divisor your library uses.** `np.var` and `np.std` divide by $n$ and pandas divides by $n-1$. Pass `ddof` explicitly.
- **Assuming the square root of an unbiased variance is an unbiased standard deviation.** $s^2$ is unbiased for $\sigma^2$, but $s$ is biased low (0.940$\sigma$ at $n = 5$).
- **Treating maximum likelihood as "the right answer".** It is the best-supported parameter *within the model you wrote*. A wrong noise model gives a precise wrong answer, and with small samples the MLE can be noticeably biased.
- **Hoping an estimator repairs a biased sample.** Bias from who is in the data (Module 00) is not in any formula; more data and cleverer recipes do not remove it.

---

## 8. Operational Validation Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: An analyst takes a 1% sample of orders and reports the largest order in it as "the largest order our shop has ever had". What is wrong, and what would you report?</strong></summary>

The largest value in a sample is never above the largest in the population, and is usually below it, so the claim is biased low. If you only have the sample, say "at least this large". If the orders have consecutive numbers and the sample is random, the tank estimator $m + m/k - 1$ gives an estimate of how many orders exist; for the largest value itself, use the full table (a `max()` over all rows costs nothing) or extreme-value methods.

</details>

<details><summary><strong>Checkpoint 2: Estimator A is unbiased with a spread of 0.02. Estimator B is biased by +0.005 with a spread of 0.01. Which is more accurate for a single estimate?</strong></summary>

Compare the MSE. A: $0 + 0.02^2 = 0.0004$. B: $0.005^2 + 0.01^2 = 0.000025 + 0.0001 = 0.000125$. B has about a third of A's MSE, so for one estimate B is more accurate. If you will average many independent copies, B's bias does not average away, so the answer can reverse.

</details>

<details><summary><strong>Checkpoint 3: Your logistic regression minimises the average log loss. What is it estimating, and under what assumption?</strong></summary>

It is the maximum-likelihood estimate of the weights for a model in which each label is yes or no with the predicted probability, independently. Minimising the average log loss and maximising the log-likelihood are the same problem up to a sign and a division by $n$. The assumption is that the labels are independent given the features and that the model's form is right.

</details>

### Checkpoint Quiz

1. What is the difference between an estimator and an estimate?
2. Write the decomposition of the mean squared error. What does it become for an unbiased estimator?
3. Why does dividing the sum of squares by $n$ understate the variance, and by how much?
4. Why is the largest serial number seen an underestimate of the number of tanks made?
5. What does maximum likelihood choose, and what is the maximum-likelihood estimate of a proportion?

<details><summary>Answers</summary>

1. The estimator is the recipe (a function of the sample, with a distribution of answers); the estimate is the number it gives on one sample.
2. $\text{MSE} = \text{bias}^2 + \text{variance}$. For an unbiased estimator the MSE is the variance.
3. The sample mean is the point closest to the sample, so squared distances from it are smaller than from the true mean: $E[SS] = (n-1)\sigma^2$. Dividing by $n$ gives $(n-1)/n$ of the variance, a 20% understatement at $n = 5$.
4. The largest number in a sample can equal the true largest but cannot exceed it, and it equals it only if that tank happened to be seen, so on average it is below: $k(N+1)/(k+1)$, about 274 for $N = 300$ and $k = 10$.
5. It chooses the parameter value that makes the observed data most probable. For a proportion that is the observed proportion, $k/n$.

</details>

---

## 9. Interview Practice

> [!interview]
> Why does the sample variance divide by $n-1$, and is it always the best choice?

<details><summary>What a strong answer covers</summary>

- The deviations from the sample mean are smaller than the deviations from the true mean, by exactly $n(\bar{x}-\mu)^2$ in total, so $E[SS] = (n-1)\sigma^2$; dividing by $n-1$ makes the estimate unbiased.
- It is not the most accurate choice for normal data: dividing by $n+1$ minimises the MSE, and $n$ is the maximum-likelihood estimate. The difference is small beyond a few dozen observations.
- The practical points: the bias vanishes as $n$ grows, libraries differ (`np.var` against pandas), and the standard deviation $s$ is still biased low.

</details>

> [!interview]
> Explain the bias-variance tradeoff in terms of estimators, and say how it relates to model error.

<details><summary>What a strong answer covers</summary>

- The MSE of an estimator splits exactly into bias squared plus variance; an estimator with a little bias and much less variance can be more accurate.
- For a model's prediction at a point, the expected squared error splits into the squared bias, the variance of the model across training sets, and the irreducible noise. Simple models have high bias and low variance; flexible models the reverse.
- Regularisation is the deliberate trade: shrinking weights adds bias and removes variance, and the amount depends on the unknown truth, so it is chosen by validation (the challenge above).

</details>

> [!interview]
> A competitor numbers its orders 1, 2, 3, and you have seen the order numbers 1,204, 3,871 and 5,120. How would you estimate how many orders they have taken, and how sure are you?

<details><summary>What a strong answer covers</summary>

- This is the tank problem: with $k = 3$ numbers and a largest of $m = 5{,}120$, the estimate is $m + m/k - 1 = 5{,}120 + 1{,}706.7 - 1 \approx 6{,}826$; the largest seen alone, 5,120, would be a lower bound.
- The uncertainty is large with $k = 3$: the spread is about $N/\sqrt{k(k+2)}$, roughly 1,800 here, and it shrinks like $1/k$ as you see more numbers.
- The assumptions to state: the numbers are consecutive from 1, you saw a random sample of them (not just recent ones), and none are skipped.

</details>

---

> [!cheatsheet] Estimation, Bias-Variance & MLE — Master Cheat Sheet
> ### 1. Core Decomposition & Corrections
> - **MSE Decomposition:** $\text{MSE}(\hat{\theta}) = (\mathbb{E}[\hat{\theta}] - \theta)^2 + \text{Var}(\hat{\theta}) = \text{Bias}^2 + \text{Variance}$.
> - **Sample Variance:** $s^2 = \frac{1}{n-1}\sum_{i=1}^n (x_i - \bar{x})^2$ is unbiased (`ddof=1` in NumPy, default in pandas).
> - **German Tank Estimator:** $\hat{N} = m + \frac{m}{k} - 1$ (MVUE for discrete uniform $\{1,\dots,N\}$, error $O(N/k)$).
>
> ### 2. Maximum Likelihood & ML Losses
> - **MLE Objective:** $\hat{\theta}_{\text{MLE}} = \arg\max_\theta \sum_{i=1}^n \log p(x_i \mid \theta)$.
> - **Gaussian Noise $\to$ MSE Loss**; **Bernoulli Labels $\to$ Binary Cross-Entropy**.
>
> ### 3. Estimator Selection Checklist
> - [ ] Check whether `ddof=1` vs `ddof=0` matters for your sample size $n$
> - [ ] Compare bias vs. variance (MSE) rather than worshipping unbiasedness alone
> - [ ] Never use the raw sample max as an estimate of a population upper bound

---

### Try It Live (Browser Python)

Run this pure-Python simulation comparing the naive sample maximum against the unbiased German Tank estimator $\hat{N} = m + m/k - 1$, and checking `ddof=0` vs `ddof=1` variance bias:

```python
import random
import statistics

random.seed(123)

# 1. German Tank Problem: True N = 1000, observe k = 15 serial numbers
N_true, k, trials = 1000, 15, 2000
max_ests, tank_ests = [], []

for _ in range(trials):
    sample = random.sample(range(1, N_true + 1), k)
    m = max(sample)
    max_ests.append(m)
    tank_ests.append(m + m / k - 1)

def mse(ests, truth):
    return sum((e - truth) ** 2 for e in ests) / len(ests)

print(f"True N = {N_true}, k = {k}")
print(f"Naive max   | mean={statistics.mean(max_ests):.1f} | bias={statistics.mean(max_ests)-N_true:+.1f} | RMSE={mse(max_ests, N_true)**0.5:.1f}")
print(f"Tank MVUE   | mean={statistics.mean(tank_ests):.1f} | bias={statistics.mean(tank_ests)-N_true:+.1f} | RMSE={mse(tank_ests, N_true)**0.5:.1f}")

# 2. Bessel's correction: Normal(0, 1), true variance = 1.0, n = 5
n = 5
var_n, var_n1 = [], []
for _ in range(5000):
    xs = [random.gauss(0, 1) for _ in range(n)]
    mu_hat = sum(xs) / n
    ss = sum((x - mu_hat) ** 2 for x in xs)
    var_n.append(ss / n)
    var_n1.append(ss / (n - 1))

print(f"Variance (n=5, truth=1.0) | MLE (/n) mean={statistics.mean(var_n):.4f} | Unbiased (/(n-1)) mean={statistics.mean(var_n1):.4f}")
```

---

## Interview questions

> [!interview]
> **Why does sample variance divide by $n - 1$ instead of $n$, and why does MLE divide by $n$?**  
> Because $\bar{x}$ is estimated from the same sample, the residuals $x_i - \bar{x}$ are slightly smaller on average than deviations from the true mean $\mu$, shrinking $\mathbb{E}[\sum (x_i - \bar{x})^2]$ to $(n-1)\sigma^2$. Dividing by $n-1$ removes this bias. MLE maximizes the joint likelihood over $\mu$ and $\sigma^2$, which analytically sets $\hat{\sigma}^2_{\text{MLE}} = \frac{1}{n}\sum(x_i - \bar{x})^2$—consistent as $n\to\infty$, but biased low in small samples.

> [!interview]
> **Give an example where a biased estimator has lower Mean Squared Error than an unbiased estimator.**  
> Ridge regression (or James-Stein shrinkage) introduces a small bias toward zero in the coefficients, which dramatically reduces estimator variance when features are collinear or $p$ is large relative to $n$. Because $\text{MSE} = \text{Bias}^2 + \text{Variance}$, the variance reduction outweighs the squared bias.

> [!interview]
> **How are Maximum Likelihood Estimation and standard ML loss functions related?**  
> Minimizing negative log-likelihood $-\sum \log p(y_i \mid x_i, \theta)$ is equivalent to maximizing likelihood. Assuming Gaussian target noise yields Mean Squared Error (L2 loss), assuming Laplace noise yields Mean Absolute Error (L1 loss), and assuming Bernoulli/Categorical outputs yields Binary/Categorical Cross-Entropy.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Estimation, Bias-Variance & MLE Quiz](/practice/quiz/ml-stat-estimation-mle-bias-variance/).

<details>
<summary><strong>1. If an estimator has bias $+2$ and variance $5$, what is its Mean Squared Error (MSE)?</strong></summary>

$\text{MSE} = \text{Bias}^2 + \text{Variance} = 2^2 + 5 = 9$.
</details>

<details>
<summary><strong>2. Is the sample standard deviation $s = \sqrt{s^2}$ an unbiased estimator of $\sigma$?</strong></summary>

No. By Jensen's inequality (since $\sqrt{\cdot}$ is strictly concave), $\mathbb{E}[\sqrt{s^2}] < \sqrt{\mathbb{E}[s^2]} = \sigma$, so $s$ is slightly biased low even though $s^2$ is unbiased for $\sigma^2$.
</details>

<details>
<summary><strong>3. In the German Tank Problem, you observe $k = 5$ serial numbers with maximum $m = 200$. What is the unbiased estimate $\hat{N}$?</strong></summary>

$\hat{N} = m + \frac{m}{k} - 1 = 200 + \frac{200}{5} - 1 = 239$.
</details>

<details>
<summary><strong>4. Why does `np.var(x)` differ from `pd.Series(x).var()` by default?</strong></summary>

NumPy defaults to `ddof=0` (the MLE, dividing by $n$), whereas pandas defaults to `ddof=1` (Bessel's unbiased estimator, dividing by $n-1$).
</details>

<details>
<summary><strong>5. What does it mean for an estimator to be consistent, and can a biased estimator be consistent?</strong></summary>

Consistency means $\hat{\theta}_n \xrightarrow{p} \theta$ as $n \to \infty$. Yes—for example, the MLE variance $\frac{1}{n}\sum (x_i - \bar{x})^2$ has bias $-\sigma^2/n \to 0$, so it is biased in finite samples but consistent.
</details>

<details>
<summary><strong>6. Which probability distribution's MLE yields L2 (squared error) regression loss?</strong></summary>

A Normal (Gaussian) conditional distribution $y_i \mid x_i \sim \mathcal{N}(\hat{y}_i, \sigma^2)$ with constant variance $\sigma^2$.
</details>

## Summary

- **Bias-Variance Tradeoff:** $\text{MSE} = \text{Bias}^2 + \text{Variance}$; accepting slight bias (like Ridge shrinkage) often cuts total error.
- **Degrees of Freedom:** $n - 1$ corrects the variance bias caused by estimating $\bar{x}$ from the same data; MLE uses $n$ and is consistent.
- **MLE Unifies Loss Functions:** Negative log-likelihood directly derives MSE (Gaussian) and cross-entropy (Bernoulli/Categorical).
- **Beware Extreme-Value Bias:** The sample maximum systematically underestimates population ceilings; use $m + m/k - 1$ for uniform serial numbers.

## Further Reading and Sources

- [German tank problem (Wikipedia)](https://en.wikipedia.org/wiki/German_tank_problem) — the table of statistical, intelligence and recorded production, the serial numbers on the parts, the estimator $m(1+1/k)-1$, its minimum-variance unbiasedness, its variance, and the bias of the sample maximum.
- [Ruggles and Brodie, "An Empirical Approach to Economic Intelligence in World War II", *Journal of the American Statistical Association* 42(237):72 to 91 (1947)](https://doi.org/10.1080/01621459.1947.10501915) — the paper the article cites; its record was confirmed through Crossref, and the figures in this lesson come from Wikipedia's table.
- [Mean squared error (Wikipedia)](https://en.wikipedia.org/wiki/Mean_squared_error) — MSE as variance plus squared bias, and the result that for a normal population the variance divisor minimising MSE is $n+1$.
- [Maximum likelihood estimation (Wikipedia)](https://en.wikipedia.org/wiki/Maximum_likelihood_estimation) — consistency, asymptotic normality, efficiency, functional invariance, the biased normal-variance example, and least squares as maximum likelihood under Gaussian noise.
- [Exponential distribution (Wikipedia)](https://en.wikipedia.org/wiki/Exponential_distribution) — the MLE $1/\bar{x}$ of the rate, the statement that it is not unbiased, and the approximate minimum-MSE estimator $(n-2)/\sum x_i$.
- [Stein's example (Wikipedia)](https://en.wikipedia.org/wiki/Stein%27s_example) — the ordinary estimator of three or more means is inadmissible under squared error, and the James-Stein shrinkage estimator beats it.

## Next

Continue to **[Module 03: Confidence Intervals](../03-confidence-intervals/README.md)**, which turns an estimate and its standard error into a range, and says exactly what "95%" does and does not mean.
