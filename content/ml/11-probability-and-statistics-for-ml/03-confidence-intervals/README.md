# Module 03: Confidence Intervals: What "95%" Does and Does Not Mean

<!-- hero: hld -->
**Track 11: Probability & Statistics for ML · Lesson 4 of 9** · Prerequisites: [Module 01: The Law of Large Numbers and the Central Limit Theorem](../01-the-law-of-large-numbers-and-the-central-limit-theorem/README.md) and [Module 02: Estimation: Bias, Variance and Maximum Likelihood](../02-estimation-bias-variance-and-maximum-likelihood/README.md)

> [!sixty]
> 1. **"95% confidence" is a property of the procedure, not this single interval.** Once computed, a fixed interval either contains $\theta$ or it does not; 95% of repeated experiments will trap $\theta$.
> 2. **Use $t$-multipliers for small-sample means.** Replacing $1.96$ with $t_{n-1,\,0.975}$ accounts for estimating $\sigma$ with $s$, preventing under-coverage when $n$ is small.
> 3. **Never use the Wald interval for extreme proportions.** $\hat{p} \pm 1.96\,SE$ collapses near $p \to 0$ or $1$ and under-covers badly; use the **Wilson score interval** instead.
> 4. **Overlapping intervals do NOT mean "no difference."** Two 95% CIs can overlap while the CI of their difference excludes zero; always compute the interval of $\hat{\theta}_1 - \hat{\theta}_2$.
> 5. **Clustered rows inflate false precision.** Multiple events per user are correlated; treating events as independent shrinks CI width and drops real coverage far below 95%.

> **Prerequisites:** [Module 01: The Law of Large Numbers and the Central Limit Theorem](../01-the-law-of-large-numbers-and-the-central-limit-theorem/README.md) (the standard error) and [Module 02: Estimation: Bias, Variance and Maximum Likelihood](../02-estimation-bias-variance-and-maximum-likelihood/README.md) (an estimate is one draw from a recipe's spread of answers).  
> **Estimated Reading Time:** 50 minutes  
> **Target Audience:** Learners who report a number with a "plus or minus" (a conversion rate, a model's accuracy, an A/B uplift, a poll) and want to know what the "plus or minus" promises, when the usual formulas fail, and why two overlapping intervals do not settle whether a difference is real

> [!TIP]
> **The Golden Rule of Confidence Intervals:** **A 95% interval is the output of a procedure that captures the true value in 95% of repeated samples. It is not a 95% probability that *this* interval captured it, and its width is not a guarantee of how precisely you know the answer.** Build it as estimate plus or minus a multiplier times the standard error, check that the formula you used is valid for your data (small counts and clustered rows break the textbook ones), and compare two groups with the interval of their *difference*, never by whether their two intervals overlap.

## Roadmap

An estimate without an uncertainty interval hides how noisy it is, yet standard confidence intervals are routinely misread and miscomputed in production dashboards. Using the wrong formula on rare events, small samples, or user-clustered logs produces intervals that claim 95% coverage while actually covering 65%.

After this lecture you will be able to:
- State the exact frequentist meaning of a 95% confidence interval and refute common misinterpretations.
- Choose between $z$-intervals, $t$-intervals, and Wilson score intervals for means and proportions.
- Explain why comparing two overlapping 95% CIs is invalid and compute the interval for the difference instead.
- Diagnose and correct under-coverage caused by clustered observations.

> [!key]
> A 95% confidence interval guarantees 95% long-run coverage only when its distributional and independence assumptions hold; use $t$-intervals for small-$n$ means, Wilson intervals for proportions, and difference intervals when comparing two groups.

<!-- play: ml-ab-power-lab -->

---

## Why This Matters

An estimate with no interval is a number that hides its own uncertainty. A model with 87% accuracy on 200 test rows, a variant that converts at 5.3% against 4.8%, a poll that says 55% support: each is a single draw from a recipe's spread of answers (Module 02), and the interval is how the spread is reported. Module 01 gave the width of that spread, the standard error. This module turns it into a statement you can put in a report, and says exactly how far that statement can be trusted.

Four things you will meet again and again come from this one idea:

- **The reading of "95%".** Almost everyone says "there is a 95% chance the true value is in this range". That is not what the number means, and the case study below shows that trained researchers make the same mistake as first-year students.
- **Formulas that quietly fail.** The textbook interval for a rate is badly wrong when the count of successes is small, and the textbook interval for a mean is too narrow for a small sample. Both are shown with their real coverage, not their advertised one (Workflow 1 and the program).
- **The overlap trap.** Two 95% intervals can overlap while the difference between the two groups is clearly real. Every dashboard that draws two error bars side by side invites this mistake (Workflow 3).
- **Rows are not always independent units.** Twenty events per user are not twenty independent draws. An interval built as if they were can be less than half as wide as it should be, and cover the truth 65% of the time instead of 95% (Workflow 5).

---

## 1. Architectural Mental Model: A Procedure Repeated Many Times

> [!model]
> Think of a confidence interval as **tossing a ring at a fixed peg**: the peg ($\theta$) never moves, and each sample throws a new ring ($\hat{\theta} \pm m \cdot SE$). "95% confidence" means 95 out of 100 throws land around the peg—not that the peg has a 95% chance of jumping inside the ring already on the ground.

The true value $\theta$ (the true mean, the true rate) is a fixed, unknown number. You draw a sample, compute an estimate and its standard error, and build an interval around the estimate. A different sample gives a different estimate, so a different interval, in a different place and with a different width. The **95%** describes the procedure: if you could repeat the whole thing many times, about 95 of every 100 intervals would contain $\theta$. It says nothing about which 95.

**Step 1: Constructing a Single Interval**

```mermaid
flowchart TD
    A["Population<br/>one fixed true value theta"] --> B["Draw a sample"]
    B --> C["Estimate and<br/>its standard error"]
    C --> D["Interval = estimate +/-<br/>multiplier * standard error"]
```

**Step 2: One Interval vs. Repeated Sampling**

```mermaid
flowchart TD
    D["This interval"] --> E["Contains theta or not;<br/>you cannot tell which"]
    R["Repeat with new samples"] --> F["Many intervals:<br/>different centres, different widths"]
    F --> G["About 95 in 100 contain theta;<br/>that is what 95% means"]
```

### The Recipe: Estimate Plus or Minus a Multiplier Times the Standard Error

Almost every interval in this module has the same shape:

$$\text{estimate} \;\pm\; \text{multiplier} \times \text{standard error}$$

The standard error comes from Module 01 (for a mean, $s/\sqrt{n}$) and the multiplier sets the confidence level. For the normal distribution the multipliers are 1.645 for 90%, **1.96 for 95%** and 2.576 for 99%.

| Interval for | Recipe | Multiplier for 95% |
| :--- | :--- | :--- |
| A mean, spread estimated from the data | $\bar{x} \pm t \cdot s/\sqrt{n}$ | $t$ with $n-1$ degrees of freedom: 2.776 at $n=5$, 2.262 at $n=10$, 2.045 at $n=30$, 1.984 at $n=100$, tending to 1.96 |
| A proportion, "Wald" (the textbook one) | $\hat{p} \pm 1.96\sqrt{\hat{p}(1-\hat{p})/n}$ | 1.96 |
| A proportion, Wilson | $\dfrac{\hat{p} + z^2/(2n)}{1 + z^2/n} \;\pm\; \dfrac{z}{1 + z^2/n}\sqrt{\dfrac{\hat{p}(1-\hat{p})}{n} + \dfrac{z^2}{4n^2}}$ | $z = 1.96$ |
| A difference of two proportions | $(\hat{p}_B - \hat{p}_A) \pm 1.96\sqrt{\dfrac{\hat{p}_A(1-\hat{p}_A)}{n_A} + \dfrac{\hat{p}_B(1-\hat{p}_B)}{n_B}}$ | 1.96 |
| A difference of two means (Welch) | $(\bar{x}_B - \bar{x}_A) \pm t\sqrt{\dfrac{s_A^2}{n_A} + \dfrac{s_B^2}{n_B}}$ | $t$ with the Welch-Satterthwaite degrees of freedom (the challenge computes them) |

### Where the 1.96 Comes From

By Module 01 the sample mean is close to normal with a spread equal to the standard error (SE). A normal distribution puts 95% of its probability within 1.96 standard deviations of its centre, so $\bar{x}$ lands within $1.96\,\text{SE}$ of the true mean $\mu$ in 95% of samples. "$\bar{x}$ is within 1.96 SE of $\mu$" and "$\mu$ is within 1.96 SE of $\bar{x}$" are the same event, so the interval $\bar{x} \pm 1.96\,\text{SE}$ contains $\mu$ in 95% of samples. That one sentence is the whole construction.

The catch is in "the standard error". When the data's spread has to be estimated by $s$, the standard error is itself a noisy number, and with a small sample it is often too small. The $t$ distribution is the exact correction for normal data: its multiplier is bigger than 1.96 and shrinks to 1.96 as $n$ grows. With $n = 5$ the plain 1.96 interval has true coverage of **87.84%**, not 95% (the program below measures 87.32% in 5,000 samples).

### What "95%" Says, and What It Does Not

Morey, Hoekstra, Rouder, Lee and Wagenmakers (2016) give the definition in one sentence: an X% confidence interval is an interval $(L, U)$ produced by a procedure that, in repeated sampling, has an X% probability of containing the true value, whatever the true value is. The probability belongs to the procedure *before* you look at the data. After you have computed $(L, U)$ the interval is a fixed pair of numbers and the true value is a fixed number: it is either inside or not, and the data cannot tell you which. A statement like "there is a 95% probability that the true value is between 50 and 54" needs a prior belief about the value, and is the job of the Bayesian methods of Module 06, not of this recipe.

Two further facts follow, and they are the ones people forget:

1. **Width is random.** The interval's width is built from the sample's own spread, so it changes from sample to sample (in the program below the first five intervals have widths from 8.79 to 18.05 for the *same* true mean). A narrow interval from one sample is not, by itself, a guarantee of a precise answer.
2. **An interval is the set of values a test would not reject.** Under the usual construction, the 95% interval contains exactly the values that a two-sided 5% test would not reject (Module 04). That is a statement about compatibility with the data, not a statement that the values inside are equally likely.

### What Makes an Interval Narrow

The width of $\text{estimate} \pm \text{multiplier} \times \text{SE}$ is $2 \times \text{multiplier} \times \text{SE}$, and each piece has a lever:

| Lever | Effect on the width | Cost |
| :--- | :--- | :--- |
| More data, $n$ | The standard error shrinks like $1/\sqrt{n}$: **four times the data halves the width** | Time, money, patience |
| Lower confidence level | 90% is $1.645/1.96 = 0.84$ of the 95% width; 99% is $2.576/1.96 = 1.31$ times as wide | You are wrong more often |
| Less spread in the data | A standard error proportional to $\sigma$, so half the spread gives half the width | Cleaner measurement, a more homogeneous population |
| A model that explains part of the spread | Residual spread is smaller than raw spread (regression, later in this track) | More assumptions |

### Choosing the Sample Size for a Proportion

Set the margin of error $m = 1.96\sqrt{p(1-p)/n}$ and solve for $n$:

$$n \approx \frac{1.96^2\, p(1-p)}{m^2}$$

The product $p(1-p)$ is largest at $p = 0.5$, where it is $0.25$ and the formula becomes $n \approx 0.9604/m^2$: for a margin of $\pm 3$ points ($m = 0.03$) that is about 1,068 people, the sample size behind the familiar "plus or minus 3 points" poll. A rare event needs fewer people for the same margin in points (at $p = 0.05$ the same $\pm 3$ points takes 203) but many more for the same margin *relative to the rate*.

---

## 2. Systematic Reference and Comparison Grids

### Reading an Interval: Right and Wrong Sentences

| Sentence | Verdict |
| :--- | :--- |
| "A procedure that produces intervals like this one contains the true value in 95% of samples." | **Correct.** This is the definition. |
| "There is a 95% probability that the true value is in this interval." | **Wrong** for a confidence interval. Once computed, the interval is fixed and so is the truth. Morey et al. call it the *fundamental confidence fallacy*. |
| "95% of the individual values lie in this interval." | **Wrong.** The interval is about the mean or rate, not about individuals. The range of individual values is far wider (a prediction interval or a quantile range). |
| "The narrower the interval, the more precisely we know the answer." | **Not guaranteed.** The width is itself a random quantity. Morey et al. call it the *precision fallacy*. |
| "The values inside the interval are the likely ones." | **Not what it says.** Morey et al. call it the *likelihood fallacy*. The interval contains the values a 5% test would not reject, which is not the same as the most probable values. |
| "If the interval excludes 0, the effect is real." | **Too strong.** The data are not compatible with exactly 0 under the model's assumptions, which says nothing about whether the effect is *important*. That depends on how large it may be, and the interval shows that range too. |

### Which Interval for Which Question

| You have | Use | Watch for |
| :--- | :--- | :--- |
| A mean of many roughly independent values | $\bar{x} \pm t\,s/\sqrt{n}$ | Heavy skew and outliers at small $n$ (the bootstrap of Module 07 is the alternative) |
| A rate or accuracy with plenty of successes and failures | Wald or Wilson (they agree) | Nothing special |
| A rate with few successes (a handful, or zero) | **Wilson**, never Wald | Wald gives a zero-width interval when there are no successes |
| Two rates (A/B test) | The interval of the difference | Never judge by overlap of the two separate intervals |
| Two means with different sizes and spreads | Welch, not the pooled formula | The pooled version can be badly wrong (the challenge) |
| Several rows per user, session or device | An interval at the user level (average per user first) | The naive one can be less than half as wide as it should be |
| A statistic with no tidy formula (a median, a ratio, an AUC) | The bootstrap (Module 07) | Needs enough data to resample |

### Two Intervals Side by Side

> [!pitfall]
> **The Overlapping Error-Bar Trap:** Seeing two 95% confidence intervals overlap (e.g., `[0.42, 0.54]` and `[0.50, 0.62]`) and concluding "there is no statistically significant difference." Because $SE(\hat{\theta}_1 - \hat{\theta}_2) = \sqrt{SE_1^2 + SE_2^2} < SE_1 + SE_2$, two 95% CIs can overlap substantially even when $p < 0.01$. Always build the CI of the difference.

| What you see | What it tells you |
| :--- | :--- |
| The two 95% intervals **do not overlap** | The difference is significant at the 5% level: the gap is more than $1.96(\text{SE}_A + \text{SE}_B)$, which is more than $1.96\sqrt{\text{SE}_A^2 + \text{SE}_B^2}$. A sufficient condition. |
| The two 95% intervals **overlap** | **Undecided.** The difference may or may not be significant. Compute the interval of the difference (Workflow 3). |
| The interval of the difference **excludes 0** | The data are not compatible with "no difference" at the 5% level, whatever the separate intervals look like. |

---

## 3. Real Case Study: Researchers Misread the Interval They Compute

If anyone could be trusted to read a confidence interval correctly it would be people who use them every day. Hoekstra, Morey, Rouder and Wagenmakers, "Robust misinterpretation of confidence intervals", *Psychonomic Bulletin & Review* 21(5):1157 to 1164 (2014), tested it. The figures below come from the paper's abstract; the record (title, journal, pages) was confirmed through Crossref.

| What | Detail |
| :--- | :--- |
| Who answered | **120 researchers** and **442 students** |
| The task | Judge six statements about a given confidence interval. **All six statements were false** |
| Result | Both groups endorsed, on average, **more than three** of the six false statements |
| Researchers against students | Researchers **hardly outperformed** the untrained students |

A caveat from the literature itself: a later re-analysis argues that the design of such a survey may have produced part of the effect artificially, so read the size of the result with care. The direction (people with training still endorse readings the definition does not support) is the point, and it matches the reading mistakes in section 2.

Morey et al. (2016), "The fallacy of placing confidence in confidence intervals", *Psychonomic Bulletin & Review* 23(1):103 to 123, name the three mistakes that survive training:

| Fallacy | The mistaken belief | The correct statement |
| :--- | :--- | :--- |
| **Fundamental confidence fallacy** | "This observed interval has an X% probability of containing the true value" | The X% is a property of the procedure over repeated samples |
| **Precision fallacy** | "The width of the interval shows how precisely we know the value" | The width is computed from the sample and varies with it |
| **Likelihood fallacy** | "The interval contains the likely values" | It contains the values the data do not rule out at that level |

```mermaid
flowchart TD
    A["Report says:<br/>95% interval from 50 to 54"] --> B["Tempting reading:<br/>95% chance truth is inside"]
    A --> C["Correct reading:<br/>procedure captures truth<br/>in 95% of samples"]
    B --> D["Needs a prior belief:<br/>Bayesian answer (Module 06)"]
    C --> E["Judged by coverage,<br/>which you can simulate"]
```

### What to Take From It

1. **The mistake is the default.** It is the natural reading of the words "95% confident", and training does not remove it. Say what the interval means in your own reports, in a sentence, rather than trusting the label.
2. **Because the definition is about repeated sampling, you can test it by repeating.** That is what the next section does: draw a hundred samples with a known true value and count how many intervals capture it. A procedure is judged by its **coverage**, and coverage is the only number that tells you whether a formula is any good.
3. **Coverage is a property of the formula *and* the data.** A formula that promises 95% can deliver 64%, 88% or 100% when its assumptions fail. Sections 4 and 5 show each of those failures with numbers.
4. **The wrong reading is not harmless.** If you believe the interval is 95% likely to contain the truth, you will treat an interval from a tiny sample as nearly as good as one from a large sample, and a result that just clears zero as nearly certain.

---

## 4. Intervals and Their Real Coverage, in Four Languages (`carousel`)

The program does **not** use real data. It uses a small fixed random generator (the state times 48271, modulo $2^{31}-1$, written out in every language so that all four draw the same numbers and print the same text). Experiment 1 draws a hundred samples of $n = 10$ from a normal distribution with true mean 50 and standard deviation 10, builds a 95% interval from each, and lists the ones that miss. Experiment 2 uses samples of $n = 5$ and compares the 1.96 multiplier with the $t$ multiplier (2.776 for 4 degrees of freedom). Experiment 3 builds Wald and Wilson intervals for a proportion at four sample sizes and rates, and counts how often each contains the true rate.

````carousel
```python
"""A 95% interval is a procedure, not a promise about one interval: judge it by how often it contains the truth.

Three experiments with a small fixed random generator (the same one in every language):
1. twenty 95% intervals for a mean (n = 10 normal draws each, true mean 50): which of them contain it;
2. the same interval built with the normal multiplier 1.96 and with the t multiplier, for samples of n = 5;
3. two intervals for a proportion, the normal ("Wald") one and the Wilson one, at four sample sizes and rates.
"""
import math

MODULUS = 2_147_483_647
state = 135_792_468


def uniform():
    """The next number of a small, fixed random generator, strictly between 0 and 1."""
    global state
    state = state * 48271 % MODULUS
    return state / MODULUS


def normal(mean, sd):
    """A normal draw by the Box-Muller method."""
    u1 = uniform()
    u2 = uniform()
    return mean + sd * math.sqrt(-2 * math.log(u1)) * math.cos(2 * math.pi * u2)


def mean_and_se(values):
    n = len(values)
    mean = sum(values) / n
    s = math.sqrt(sum((v - mean) ** 2 for v in values) / (n - 1))
    return mean, s / math.sqrt(n)


MU, SIGMA = 50.0, 10.0
T_9, T_4, Z = 2.262157, 2.776445, 1.96  # the 97.5% points of t with 9 and 4 degrees of freedom, and of the normal

# 1. a hundred intervals from a hundred samples
print(f"one hundred 95% intervals for a mean (n = 10, true mean {MU:.0f}); the first five:")
hits = 0
misses = []
for k in range(1, 101):
    mean, se = mean_and_se([normal(MU, SIGMA) for _ in range(10)])
    low, high = mean - T_9 * se, mean + T_9 * se
    inside = low <= MU <= high
    hits += inside
    if not inside:
        misses.append((k, low, high))
    if k <= 5:
        print(f"  {k:3d}: [{low:6.2f}, {high:6.2f}]  width {high - low:5.2f}")
print(f"  {hits} of 100 contain the true mean. The ones that do not:")
for k, low, high in misses:
    print(f"  {k:3d}: [{low:6.2f}, {high:6.2f}]  the true mean is {'above' if MU > high else 'below'} the interval")

# 2. the multiplier matters when n is small
SAMPLES = 5_000
print(f"{SAMPLES} samples of n = 5: how often does mean +/- multiplier x SE contain the true mean?")
print(f"  {'multiplier':>12s}{'coverage':>10s}{'average width':>15s}")
for label, multiplier in (("1.96 (normal)", Z), ("2.776 (t, 4 df)", T_4)):
    covered = 0
    width = 0.0
    for _ in range(SAMPLES):
        mean, se = mean_and_se([normal(MU, SIGMA) for _ in range(5)])
        covered += abs(mean - MU) <= multiplier * se
        width += 2 * multiplier * se
    print(f"  {label:>16s}{covered / SAMPLES * 100:9.2f}%{width / SAMPLES:15.2f}")


# 3. intervals for a proportion
def wald(k, n):
    p = k / n
    half = Z * math.sqrt(p * (1 - p) / n)
    return p - half, p + half


def wilson(k, n):
    p = k / n
    centre = (p + Z * Z / (2 * n)) / (1 + Z * Z / n)
    half = Z * math.sqrt(p * (1 - p) / n + Z * Z / (4 * n * n)) / (1 + Z * Z / n)
    return centre - half, centre + half


print(f"{SAMPLES} samples for each row: how often does the 95% interval for a proportion contain the true rate?")
print(f"  {'n':>5s}{'true rate':>11s}{'Wald':>10s}{'Wilson':>10s}   samples where Wald has zero width")
for n, p in ((20, 0.5), (20, 0.1), (50, 0.05), (200, 0.02)):
    covered_wald = covered_wilson = zero_width = 0
    for _ in range(SAMPLES):
        k = sum(1 for _ in range(n) if uniform() < p)
        low, high = wald(k, n)
        covered_wald += low <= p <= high
        zero_width += low == high
        low, high = wilson(k, n)
        covered_wilson += low <= p <= high
    print(f"  {n:5d}{p:11.2f}{covered_wald / SAMPLES * 100:9.2f}%{covered_wilson / SAMPLES * 100:9.2f}%{zero_width / SAMPLES * 100:12.2f}%")
```

<!-- slide -->

```typescript
// A 95% interval is a procedure, not a promise about one interval: judge it by how often it contains the truth
// (the same program as the Python tab, with a small fixed random generator so that every language draws the same numbers).
const MODULUS = 2_147_483_647;
let state = 135_792_468;

// The next number of a small, fixed random generator, strictly between 0 and 1.
function uniform(): number {
  state = (state * 48271) % MODULUS;
  return state / MODULUS;
}

// A normal draw by the Box-Muller method.
function normal(mean: number, sd: number): number {
  const u1 = uniform();
  const u2 = uniform();
  return mean + sd * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function meanAndSe(values: number[]): [number, number] {
  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const s = Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / (n - 1));
  return [mean, s / Math.sqrt(n)];
}

const MU = 50.0;
const SIGMA = 10.0;
const T_9 = 2.262157; // the 97.5% points of t with 9 and 4 degrees of freedom, and of the normal
const T_4 = 2.776445;
const Z = 1.96;
const sample = (n: number) => Array.from({ length: n }, () => normal(MU, SIGMA));

// 1. a hundred intervals from a hundred samples
console.log(`one hundred 95% intervals for a mean (n = 10, true mean ${MU.toFixed(0)}); the first five:`);
let hits = 0;
const misses: [number, number, number][] = [];
for (let k = 1; k <= 100; k++) {
  const [mean, se] = meanAndSe(sample(10));
  const low = mean - T_9 * se;
  const high = mean + T_9 * se;
  const inside = low <= MU && MU <= high;
  if (inside) hits++;
  else misses.push([k, low, high]);
  if (k <= 5) console.log(`  ${String(k).padStart(3)}: [${low.toFixed(2).padStart(6)}, ${high.toFixed(2).padStart(6)}]  width ${(high - low).toFixed(2).padStart(5)}`);
}
console.log(`  ${hits} of 100 contain the true mean. The ones that do not:`);
for (const [k, low, high] of misses) {
  console.log(`  ${String(k).padStart(3)}: [${low.toFixed(2).padStart(6)}, ${high.toFixed(2).padStart(6)}]  the true mean is ${MU > high ? "above" : "below"} the interval`);
}

// 2. the multiplier matters when n is small
const SAMPLES = 5_000;
console.log(`${SAMPLES} samples of n = 5: how often does mean +/- multiplier x SE contain the true mean?`);
console.log(`  ${"multiplier".padStart(12)}${"coverage".padStart(10)}${"average width".padStart(15)}`);
for (const [label, multiplier] of [["1.96 (normal)", Z], ["2.776 (t, 4 df)", T_4]] as [string, number][]) {
  let covered = 0;
  let width = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const [mean, se] = meanAndSe(sample(5));
    if (Math.abs(mean - MU) <= multiplier * se) covered++;
    width += 2 * multiplier * se;
  }
  console.log(`  ${label.padStart(16)}${((covered / SAMPLES) * 100).toFixed(2).padStart(9)}%${(width / SAMPLES).toFixed(2).padStart(15)}`);
}

// 3. intervals for a proportion
function wald(k: number, n: number): [number, number] {
  const p = k / n;
  const half = Z * Math.sqrt((p * (1 - p)) / n);
  return [p - half, p + half];
}

function wilson(k: number, n: number): [number, number] {
  const p = k / n;
  const centre = (p + (Z * Z) / (2 * n)) / (1 + (Z * Z) / n);
  const half = (Z * Math.sqrt((p * (1 - p)) / n + (Z * Z) / (4 * n * n))) / (1 + (Z * Z) / n);
  return [centre - half, centre + half];
}

console.log(`${SAMPLES} samples for each row: how often does the 95% interval for a proportion contain the true rate?`);
console.log(`  ${"n".padStart(5)}${"true rate".padStart(11)}${"Wald".padStart(10)}${"Wilson".padStart(10)}   samples where Wald has zero width`);
for (const [n, p] of [[20, 0.5], [20, 0.1], [50, 0.05], [200, 0.02]] as [number, number][]) {
  let coveredWald = 0;
  let coveredWilson = 0;
  let zeroWidth = 0;
  for (let i = 0; i < SAMPLES; i++) {
    let k = 0;
    for (let j = 0; j < n; j++) if (uniform() < p) k++;
    let [low, high] = wald(k, n);
    if (low <= p && p <= high) coveredWald++;
    if (low === high) zeroWidth++;
    [low, high] = wilson(k, n);
    if (low <= p && p <= high) coveredWilson++;
  }
  console.log(`  ${String(n).padStart(5)}${p.toFixed(2).padStart(11)}${((coveredWald / SAMPLES) * 100).toFixed(2).padStart(9)}%` +
    `${((coveredWilson / SAMPLES) * 100).toFixed(2).padStart(9)}%${((zeroWidth / SAMPLES) * 100).toFixed(2).padStart(12)}%`);
}
```

<!-- slide -->

```go
// A 95% interval is a procedure, not a promise about one interval: judge it by how often it contains the truth
// (the same program as the Python tab, with a small fixed random generator so that every language draws the same numbers).
package main

import (
	"fmt"
	"math"
)

const modulus int64 = 2147483647

var state int64 = 135792468

// uniform returns the next number of a small, fixed random generator, strictly between 0 and 1.
func uniform() float64 {
	state = state * 48271 % modulus
	return float64(state) / float64(modulus)
}

// normal returns a normal draw by the Box-Muller method.
func normal(mean, sd float64) float64 {
	u1 := uniform()
	u2 := uniform()
	return mean + sd*math.Sqrt(-2*math.Log(u1))*math.Cos(2*math.Pi*u2)
}

func meanAndSe(values []float64) (float64, float64) {
	n := float64(len(values))
	sum := 0.0
	for _, v := range values {
		sum += v
	}
	mean := sum / n
	squares := 0.0
	for _, v := range values {
		squares += (v - mean) * (v - mean)
	}
	return mean, math.Sqrt(squares/(n-1)) / math.Sqrt(n)
}

const (
	mu    = 50.0
	sigma = 10.0
	t9    = 2.262157 // the 97.5% points of t with 9 and 4 degrees of freedom, and of the normal
	t4    = 2.776445
	z     = 1.96
)

func sample(n int) []float64 {
	values := make([]float64, n)
	for i := range values {
		values[i] = normal(mu, sigma)
	}
	return values
}

func wald(k, n int) (float64, float64) {
	p := float64(k) / float64(n)
	half := z * math.Sqrt(p*(1-p)/float64(n))
	return p - half, p + half
}

func wilson(k, n int) (float64, float64) {
	p, m := float64(k)/float64(n), float64(n)
	centre := (p + z*z/(2*m)) / (1 + z*z/m)
	half := z * math.Sqrt(p*(1-p)/m+z*z/(4*m*m)) / (1 + z*z/m)
	return centre - half, centre + half
}

func main() {
	// 1. a hundred intervals from a hundred samples
	fmt.Printf("one hundred 95%% intervals for a mean (n = 10, true mean %.0f); the first five:\n", mu)
	hits := 0
	type miss struct{ k int; low, high float64 }
	var misses []miss
	for k := 1; k <= 100; k++ {
		mean, se := meanAndSe(sample(10))
		low, high := mean-t9*se, mean+t9*se
		if low <= mu && mu <= high {
			hits++
		} else {
			misses = append(misses, miss{k, low, high})
		}
		if k <= 5 {
			fmt.Printf("  %3d: [%6.2f, %6.2f]  width %5.2f\n", k, low, high, high-low)
		}
	}
	fmt.Printf("  %d of 100 contain the true mean. The ones that do not:\n", hits)
	for _, m := range misses {
		side := "below"
		if mu > m.high {
			side = "above"
		}
		fmt.Printf("  %3d: [%6.2f, %6.2f]  the true mean is %s the interval\n", m.k, m.low, m.high, side)
	}

	// 2. the multiplier matters when n is small
	const samples = 5000
	fmt.Printf("%d samples of n = 5: how often does mean +/- multiplier x SE contain the true mean?\n", samples)
	fmt.Printf("  %12s%10s%15s\n", "multiplier", "coverage", "average width")
	for _, c := range []struct {
		label      string
		multiplier float64
	}{{"1.96 (normal)", z}, {"2.776 (t, 4 df)", t4}} {
		covered, width := 0, 0.0
		for i := 0; i < samples; i++ {
			mean, se := meanAndSe(sample(5))
			if math.Abs(mean-mu) <= c.multiplier*se {
				covered++
			}
			width += 2 * c.multiplier * se
		}
		fmt.Printf("  %16s%9.2f%%%15.2f\n", c.label, float64(covered)/samples*100, width/samples)
	}

	// 3. intervals for a proportion
	fmt.Printf("%d samples for each row: how often does the 95%% interval for a proportion contain the true rate?\n", samples)
	fmt.Printf("  %5s%11s%10s%10s   samples where Wald has zero width\n", "n", "true rate", "Wald", "Wilson")
	for _, c := range []struct {
		n int
		p float64
	}{{20, 0.5}, {20, 0.1}, {50, 0.05}, {200, 0.02}} {
		coveredWald, coveredWilson, zeroWidth := 0, 0, 0
		for i := 0; i < samples; i++ {
			k := 0
			for j := 0; j < c.n; j++ {
				if uniform() < c.p {
					k++
				}
			}
			low, high := wald(k, c.n)
			if low <= c.p && c.p <= high {
				coveredWald++
			}
			if low == high {
				zeroWidth++
			}
			low, high = wilson(k, c.n)
			if low <= c.p && c.p <= high {
				coveredWilson++
			}
		}
		fmt.Printf("  %5d%11.2f%9.2f%%%9.2f%%%12.2f%%\n", c.n, c.p, float64(coveredWald)/samples*100, float64(coveredWilson)/samples*100, float64(zeroWidth)/samples*100)
	}
}
```

<!-- slide -->

```csharp
// A 95% interval is a procedure, not a promise about one interval: judge it by how often it contains the truth
// (the same program as the Python tab, with a small fixed random generator so that every language draws the same numbers).
using System;
using System.Collections.Generic;
using System.Linq;

const long Modulus = 2_147_483_647;
long state = 135_792_468;

// The next number of a small, fixed random generator, strictly between 0 and 1.
double Uniform()
{
    state = state * 48271 % Modulus;
    return (double)state / Modulus;
}

// A normal draw by the Box-Muller method.
double Normal(double mean, double sd)
{
    double u1 = Uniform();
    double u2 = Uniform();
    return mean + sd * Math.Sqrt(-2 * Math.Log(u1)) * Math.Cos(2 * Math.PI * u2);
}

(double Mean, double Se) MeanAndSe(double[] values)
{
    int n = values.Length;
    double mean = values.Sum() / n;
    double s = Math.Sqrt(values.Sum(v => (v - mean) * (v - mean)) / (n - 1));
    return (mean, s / Math.Sqrt(n));
}

const double Mu = 50.0;
const double Sigma = 10.0;
const double T9 = 2.262157; // the 97.5% points of t with 9 and 4 degrees of freedom, and of the normal
const double T4 = 2.776445;
const double Z = 1.96;
double[] Sample(int n) => Enumerable.Range(0, n).Select(_ => Normal(Mu, Sigma)).ToArray();

// 1. a hundred intervals from a hundred samples
Console.WriteLine($"one hundred 95% intervals for a mean (n = 10, true mean {Mu:F0}); the first five:");
int hits = 0;
var misses = new List<(int K, double Low, double High)>();
for (int k = 1; k <= 100; k++)
{
    var (mean, se) = MeanAndSe(Sample(10));
    double low = mean - T9 * se, high = mean + T9 * se;
    if (low <= Mu && Mu <= high) hits++;
    else misses.Add((k, low, high));
    if (k <= 5) Console.WriteLine($"  {k,3}: [{low,6:F2}, {high,6:F2}]  width {high - low,5:F2}");
}
Console.WriteLine($"  {hits} of 100 contain the true mean. The ones that do not:");
foreach (var (k, low, high) in misses)
{
    Console.WriteLine($"  {k,3}: [{low,6:F2}, {high,6:F2}]  the true mean is {(Mu > high ? "above" : "below")} the interval");
}

// 2. the multiplier matters when n is small
const int Samples = 5_000;
Console.WriteLine($"{Samples} samples of n = 5: how often does mean +/- multiplier x SE contain the true mean?");
Console.WriteLine($"  {"multiplier",12}{"coverage",10}{"average width",15}");
foreach (var (label, multiplier) in new[] { ("1.96 (normal)", Z), ("2.776 (t, 4 df)", T4) })
{
    int covered = 0;
    double width = 0;
    for (int i = 0; i < Samples; i++)
    {
        var (mean, se) = MeanAndSe(Sample(5));
        if (Math.Abs(mean - Mu) <= multiplier * se) covered++;
        width += 2 * multiplier * se;
    }
    Console.WriteLine($"  {label,16}{(double)covered / Samples * 100,9:F2}%{width / Samples,15:F2}");
}

// 3. intervals for a proportion
(double, double) Wald(int k, int n)
{
    double p = (double)k / n;
    double half = Z * Math.Sqrt(p * (1 - p) / n);
    return (p - half, p + half);
}

(double, double) Wilson(int k, int n)
{
    double p = (double)k / n;
    double centre = (p + Z * Z / (2 * n)) / (1 + Z * Z / n);
    double half = Z * Math.Sqrt(p * (1 - p) / n + Z * Z / (4.0 * n * n)) / (1 + Z * Z / n);
    return (centre - half, centre + half);
}

Console.WriteLine($"{Samples} samples for each row: how often does the 95% interval for a proportion contain the true rate?");
Console.WriteLine($"  {"n",5}{"true rate",11}{"Wald",10}{"Wilson",10}   samples where Wald has zero width");
foreach (var (n, p) in new[] { (20, 0.5), (20, 0.1), (50, 0.05), (200, 0.02) })
{
    int coveredWald = 0, coveredWilson = 0, zeroWidth = 0;
    for (int i = 0; i < Samples; i++)
    {
        int k = 0;
        for (int j = 0; j < n; j++) if (Uniform() < p) k++;
        var (low, high) = Wald(k, n);
        if (low <= p && p <= high) coveredWald++;
        if (low == high) zeroWidth++;
        (low, high) = Wilson(k, n);
        if (low <= p && p <= high) coveredWilson++;
    }
    Console.WriteLine($"  {n,5}{p,11:F2}{(double)coveredWald / Samples * 100,9:F2}%{(double)coveredWilson / Samples * 100,9:F2}%{(double)zeroWidth / Samples * 100,12:F2}%");
}
```
````

**Observed output (identical in Python 3.13.14, Node 24, Go 1.22 and .NET 10):**

```text
one hundred 95% intervals for a mean (n = 10, true mean 50); the first five:
    1: [ 41.93,  55.14]  width 13.21
    2: [ 43.63,  53.14]  width  9.51
    3: [ 45.19,  63.24]  width 18.05
    4: [ 46.65,  55.44]  width  8.79
    5: [ 42.22,  57.19]  width 14.96
  94 of 100 contain the true mean. The ones that do not:
   29: [ 50.43,  61.36]  the true mean is below the interval
   35: [ 40.14,  48.68]  the true mean is above the interval
   57: [ 50.19,  64.45]  the true mean is below the interval
   80: [ 34.45,  49.36]  the true mean is above the interval
   86: [ 50.39,  59.08]  the true mean is below the interval
   99: [ 41.10,  49.51]  the true mean is above the interval
5000 samples of n = 5: how often does mean +/- multiplier x SE contain the true mean?
    multiplier  coverage  average width
     1.96 (normal)    87.32%          16.53
   2.776 (t, 4 df)    95.48%          23.49
5000 samples for each row: how often does the 95% interval for a proportion contain the true rate?
      n  true rate      Wald    Wilson   samples where Wald has zero width
     20       0.50    95.80%    95.80%        0.00%
     20       0.10    86.84%    95.38%       12.84%
     50       0.05    91.78%    96.00%        8.00%
    200       0.02    90.46%    93.74%        1.50%
```

What to notice:

- **94 of 100 intervals contain the true mean, and nothing marks the other six.** The misses fall on both sides (three have the true mean below the interval, three above), so the procedure is not biased in either direction. With a 5% miss rate you expect 5 of 100, give or take about 2, so 94 is an ordinary result. The interval `[50.43, 61.36]` (a miss) looks no different from `[46.65, 55.44]` (a hit): you cannot tell from one interval which kind you hold.
- **The width changes a lot from sample to sample.** The first five intervals have widths 13.21, 9.51, 18.05, 8.79 and 14.96, and the true mean is the same 50 each time. The width is built from each sample's own spread, so one sample's narrow interval is not a promise that the answer is precise.
- **A small sample needs the $t$ multiplier.** With $n = 5$, the 1.96 interval contains the true mean in only **87.32%** of 5,000 samples (the exact value is 87.84%), while the $t$ interval's 2.776 gives **95.48%**. The honest interval is 42% wider (23.49 against 16.53 on average), and that extra width is not waste: it is the price of being right 95% of the time.
- **The textbook interval for a proportion fails when successes are rare.** At $n = 20$ and a true rate of 0.10, the Wald interval contains the truth only **86.84%** of the time; Wilson gets 95.38%. At $n = 20$ and a rate of 0.50 they are identical at 95.80%, so on a balanced rate you would never notice the difference.
- **Part of the Wald failure is a zero-width interval.** With no successes, $\hat{p} = 0$ and the Wald interval is the single point 0, which cannot contain 0.10. That happens in 12.84% of the samples at $n = 20$ and $p = 0.10$ (theory: $0.9^{20} = 12.16\%$), 8.00% at $n = 50$ and $p = 0.05$ ($0.95^{50} = 7.69\%$), and 1.50% at $n = 200$ and $p = 0.02$ ($0.98^{200} = 1.76\%$). A report that says "0% plus or minus 0%" is a bug, not a result.
- **Wilson is better, not perfect.** At $n = 200$ and $p = 0.02$ it contains the truth 93.74% of the time. The Wikipedia article on the binomial proportion interval describes the Wilson interval as consistently closer to the nominal value than Wald, and notes that some authors prefer the Agresti-Coull interval for larger $n$ (Brown, Cai and DasGupta, 2001). Better does not mean exact.

---

## 5. Practical Hands-On Verification Workflows (Python 3.13, NumPy 2.5.5, pandas 3.1.2, SciPy 1.18.1)

### Workflow 1: The Exact Coverage of Two Intervals for a Proportion

The simulation above is noisy. For a proportion the coverage can be computed exactly: for a given true rate $p$, add up the binomial probability of every count $k$ whose interval contains $p$. No random numbers are involved.

```python
# Workflow 1: the exact coverage of two 95% intervals for a proportion. No simulation: for each true rate p, add up the
# binomial probability of every count k whose interval contains p. The Wald interval is p_hat +/- 1.96 SE; Wilson is its
# better-behaved relative.
from math import comb, sqrt

import pandas as pd

Z = 1.96


def wald(k, n):
    p = k / n
    half = Z * sqrt(p * (1 - p) / n)
    return p - half, p + half


def wilson(k, n):
    p = k / n
    centre = (p + Z * Z / (2 * n)) / (1 + Z * Z / n)
    half = Z * sqrt(p * (1 - p) / n + Z * Z / (4 * n * n)) / (1 + Z * Z / n)
    return centre - half, centre + half


def coverage(interval, n, p):
    total = 0.0
    for k in range(n + 1):
        low, high = interval(k, n)
        if low <= p <= high:
            total += comb(n, k) * p**k * (1 - p) ** (n - k)
    return total


rows = []
for n, p in ((20, 0.5), (20, 0.2), (20, 0.1), (20, 0.05), (50, 0.05), (200, 0.02), (1_000, 0.02), (1_000, 0.005)):
    rows.append({"n": n, "true rate": p, "expected successes": n * p,
                 "Wald": coverage(wald, n, p) * 100, "Wilson": coverage(wilson, n, p) * 100})
print(pd.DataFrame(rows).round({"Wald": 2, "Wilson": 2}).to_string(index=False))
```

**Observed Output:**

```text
   n  true rate  expected successes  Wald  Wilson
  20      0.500                10.0 95.86   95.86
  20      0.200                 4.0 92.08   95.63
  20      0.100                 2.0 87.60   95.68
  20      0.050                 1.0 63.89   92.45
  50      0.050                 2.5 91.99   96.22
 200      0.020                 4.0 90.81   93.31
1000      0.020                20.0 94.97   94.67
1000      0.005                 5.0 87.07   96.19
```

What to notice:

- **The Wald interval collapses as the expected number of successes falls.** At $n = 20$ the coverage goes 95.86%, 92.08%, 87.60% and **63.89%** as the true rate falls from 0.5 to 0.05, i.e. from 10 expected successes to 1.
- **Wilson holds up much better.** For the same rows it gives 95.86%, 95.63%, 95.68% and 92.45%. It also falls at one expected success, but from a much better place.
- **A big sample does not rescue a rare event.** At $n = 1{,}000$ and a rate of 0.5% (5 expected successes) Wald covers 87.07% of the time and Wilson 96.19%. What matters is the expected *count* of successes (and of failures), not $n$ alone.
- **Wilson is not uniformly better.** At $n = 1{,}000$ and a rate of 2% (20 expected successes) Wald gives 94.97% and Wilson 94.67%: a tie. The coverage of both depends on $n$ and $p$ in an irregular way, which is the "erratic behaviour" that Brown, Cai and DasGupta (2001) documented for the Wald interval.
- **Where the simulation and the exact numbers meet.** The program's Wald figures (86.84% at $n = 20$, $p = 0.1$; 91.78% at $n = 50$, $p = 0.05$; 90.46% at $n = 200$, $p = 0.02$) sit within 0.8 points of the exact 87.60%, 91.99% and 90.81%. That is about what 5,000 repetitions allow: the standard error of a simulated coverage near 90% is about 0.4 points.

### Workflow 2: The Margin of Error, and What a Smaller One Costs

```python
# Workflow 2: the margin of error of a poll or a rate, and how many people it takes. For a proportion near 50% the
# 95% margin is 1.96 * sqrt(0.25 / n), about 1 / sqrt(n); halving it needs four times the sample.
import numpy as np
import pandas as pd

margin = pd.DataFrame({"n": [100, 400, 1_000, 2_500, 10_000, 40_000]})
margin["margin at 50%"] = 1.96 * np.sqrt(0.25 / margin["n"])
margin["1/sqrt(n)"] = 1 / np.sqrt(margin["n"])
margin["margin at 5%"] = 1.96 * np.sqrt(0.05 * 0.95 / margin["n"])
print((margin.set_index("n") * 100).round(2).to_string())

print()
need = pd.DataFrame({"margin wanted (points)": [5, 3, 2, 1, 0.5]})
need["n at 50%"] = np.ceil(1.96**2 * 0.25 / (need["margin wanted (points)"] / 100) ** 2).astype(int)
need["n at 5%"] = np.ceil(1.96**2 * 0.05 * 0.95 / (need["margin wanted (points)"] / 100) ** 2).astype(int)
print(need.to_string(index=False))
```

**Observed Output:**

```text
       margin at 50%  1/sqrt(n)  margin at 5%
n                                            
100             9.80      10.00          4.27
400             4.90       5.00          2.14
1000            3.10       3.16          1.35
2500            1.96       2.00          0.85
10000           0.98       1.00          0.43
40000           0.49       0.50          0.21

 margin wanted (points)  n at 50%  n at 5%
                    5.0       385       73
                    3.0      1068      203
                    2.0      2401      457
                    1.0      9604     1825
                    0.5     38416     7300
```

What to notice:

- **At 50% the margin is about $100/\sqrt{n}$ points.** It is 9.80 at $n = 100$, 3.10 at 1,000 and 0.98 at 10,000, tracking the $1/\sqrt{n}$ column (10.00, 3.16, 1.00 in points).
- **Halving the margin takes four times the sample.** 400 people give 4.90 and 100 give 9.80; 10,000 give 0.98 and 2,500 give 1.96. Going from $\pm 3$ points (1,068 people) to $\pm 1$ point takes 9,604.
- **A rarer rate has a smaller margin in points but a larger one relative to the rate.** At 5% and $n = 10{,}000$ the margin is 0.43 points, which is 8.6% of the rate itself, against 2% of the rate for a 50% rate at the same $n$.
- **These are the margins for a simple random sample.** Weighting, clustering and non-response (Module 00) make real margins larger.

### Workflow 3: Overlapping Intervals Do Not Mean "No Difference"

Variant A converts 480 of 10,000 visitors and variant B converts 530 in case 1 or 560 in case 2. Each rate has its own interval, and so does the difference.

```python
# Workflow 3: two conversion rates, A and B, with 10,000 visitors each. Give each rate its interval and the difference its
# own interval. Overlapping intervals for A and B do not tell you whether the difference is real: only the interval of the
# difference does.
import numpy as np
import pandas as pd

Z = 1.96


def rate_interval(k, n):
    p = k / n
    half = Z * np.sqrt(p * (1 - p) / n)
    return p - half, p + half


rows = []
for name, k_a, k_b in (("case 1: 480 vs 530", 480, 530), ("case 2: 480 vs 560", 480, 560)):
    n = 10_000
    p_a, p_b = k_a / n, k_b / n
    lo_a, hi_a = rate_interval(k_a, n)
    lo_b, hi_b = rate_interval(k_b, n)
    se = np.sqrt(p_a * (1 - p_a) / n + p_b * (1 - p_b) / n)
    diff = p_b - p_a
    rows.append({
        "case": name,
        "A": f"{lo_a * 100:.2f} to {hi_a * 100:.2f}",
        "B": f"{lo_b * 100:.2f} to {hi_b * 100:.2f}",
        "A and B overlap": max(lo_a, lo_b) <= min(hi_a, hi_b),
        "B - A": f"{diff * 100:.2f}",
        "interval of B - A": f"{(diff - Z * se) * 100:.2f} to {(diff + Z * se) * 100:.2f}",
        "excludes 0": diff - Z * se > 0,
    })
print(pd.DataFrame(rows).T.to_string(header=False))
```

**Observed Output:**

```text
case               case 1: 480 vs 530  case 2: 480 vs 560
A                        4.38 to 5.22        4.38 to 5.22
B                        4.86 to 5.74        5.15 to 6.05
A and B overlap                  True                True
B - A                            0.50                0.80
interval of B - A       -0.11 to 1.11        0.18 to 1.42
excludes 0                      False                True
```

What to notice:

- **Case 1 is a genuine "not sure".** The difference is 0.50 points and its interval, $-0.11$ to $1.11$, includes 0. The two separate intervals overlap too, so both ways of looking agree.
- **Case 2 is where the overlap trap bites.** The separate intervals still overlap (A reaches 5.22 and B starts at 5.15), so a dashboard with two error bars would look inconclusive. But the difference is 0.80 points and its interval, **0.18 to 1.42**, excludes 0.
- **Why they disagree.** The interval of the difference uses $\sqrt{\text{SE}_A^2 + \text{SE}_B^2}$, which is smaller than the $\text{SE}_A + \text{SE}_B$ that "do the bars touch" implicitly uses. Non-overlap is a sufficient condition for significance, not a necessary one (section 2).
- **Neither case says the effect is big.** In case 2 the data are compatible with an uplift of as little as 0.18 points or as much as 1.42, an eight-fold range, and whether 0.18 matters is a business decision, not a statistical one.

### Workflow 4: The Interval Around a Model's Accuracy

A model scores 87% on a test set of $n$ rows. The Wilson interval shows how much of that 87% is the model and how much is the luck of the draw of test rows.

```python
# Workflow 4: the interval around a model's accuracy. A test set of n rows gives an accuracy with a Wilson interval; the
# interval is what tells you whether 0.87 against 0.88 is a difference or noise.
import numpy as np
import pandas as pd

Z = 1.96


def wilson(p, n):
    centre = (p + Z * Z / (2 * n)) / (1 + Z * Z / n)
    half = Z * np.sqrt(p * (1 - p) / n + Z * Z / (4 * n * n)) / (1 + Z * Z / n)
    return centre - half, centre + half


rows = []
for n in (100, 500, 2_000, 10_000):
    low, high = wilson(0.87, n)
    rows.append({"test rows": n, "accuracy": 0.87, "low": low, "high": high, "half-width (points)": (high - low) / 2 * 100})
print(pd.DataFrame(rows).round(4).to_string(index=False))
print()
# how many test rows to tell 0.87 from 0.88 when each is measured on its own test set? the half-width must drop to about half the gap
for n in (500, 5_000, 20_000, 50_000):
    low_a, high_a = wilson(0.87, n)
    low_b, high_b = wilson(0.88, n)
    print(f"n = {n:6d}: 0.87 is {low_a:.4f} to {high_a:.4f}, 0.88 is {low_b:.4f} to {high_b:.4f}, overlap: {max(low_a, low_b) <= min(high_a, high_b)}")
print()
# the smallest test set (in steps of 100 rows, each model on its own test set) where the two intervals stop overlapping, and where the interval of the difference stops containing 0
first_apart = next(n for n in range(100, 100_001, 100) if max(wilson(0.87, n)[0], wilson(0.88, n)[0]) > min(wilson(0.87, n)[1], wilson(0.88, n)[1]))
first_significant = next(n for n in range(100, 100_001, 100) if 0.01 - Z * np.sqrt((0.87 * 0.13 + 0.88 * 0.12) / n) > 0)
print(f"0.87 and 0.88 stop overlapping at n = {first_apart}; the interval of the difference excludes 0 from n = {first_significant}")
```

**Observed Output:**

```text
 test rows  accuracy    low   high  half-width (points)
       100      0.87 0.7902 0.9224               6.6117
       500      0.87 0.8377 0.8967               2.9501
      2000      0.87 0.8545 0.8840               1.4742
     10000      0.87 0.8633 0.8764               0.6592

n =    500: 0.87 is 0.8377 to 0.8967, 0.88 is 0.8486 to 0.9056, overlap: True
n =   5000: 0.87 is 0.8604 to 0.8790, 0.88 is 0.8707 to 0.8887, overlap: True
n =  20000: 0.87 is 0.8653 to 0.8746, 0.88 is 0.8754 to 0.8844, overlap: False
n =  50000: 0.87 is 0.8670 to 0.8729, 0.88 is 0.8771 to 0.8828, overlap: False

0.87 and 0.88 stop overlapping at n = 16900; the interval of the difference excludes 0 from n = 8500
```

What to notice:

- **87% on 100 rows means 79% to 92%.** The half-width is 6.6 points, which would swallow most differences between two models. On 500 rows it is 2.95 points, on 2,000 it is 1.47 and on 10,000 it is 0.66.
- **Telling 0.87 from 0.88 is expensive.** If each model is scored on its own test set, the two Wilson intervals still overlap at 500 and at 5,000 rows each, and stop overlapping at about 16,900 rows each (the search steps by 100). The interval of the *difference* (the textbook formula for two rates) excludes 0 from about 8,500 rows each: Workflow 3 again, the overlap rule is the more demanding one.
- **Same rows, different story.** If both models are scored on the *same* test rows, the comparison should be paired (the models make correlated mistakes), and the difference is usually estimated more tightly than this program shows. The figures here are for two independent test sets.
- **The honest report is "87% (95% interval 82% to 91%, 200 rows)".** At $n = 200$ the Wilson interval is 81.6% to 91.0%. Reporting a bare "87%" implies a precision the test set cannot support.

### Workflow 5: Rows Are Not Always Independent Units

100 users each have 20 events. Users differ a lot in their own rate (the average is 0.10 but individual rates range widely), so events from the same user are alike. The naive interval treats the 2,000 events as 2,000 independent draws. The user-level interval averages each user's events first and treats the 100 users as the sample. Both are repeated 4,000 times against the known true rate of 0.10.

```python
# Workflow 5: rows are not independent units. 100 users, 20 events each, and every user has their own rate (mean 0.10, so users
# differ a lot). The "naive" interval treats the 2,000 events as 2,000 independent draws; the "user-level" interval averages
# each user first and treats the 100 users as the sample. Coverage of the true rate 0.10 over 4,000 repetitions.
import numpy as np
import pandas as pd

rng = np.random.default_rng(21)
USERS, EVENTS, REPEATS = 100, 20, 4_000
A, B = 0.5, 4.5  # each user's rate is Beta(0.5, 4.5): mean 0.10, standard deviation about 0.12
TRUE = A / (A + B)
T_99 = 1.984217  # the 97.5% point of t with 99 degrees of freedom

rates = rng.beta(A, B, size=(REPEATS, USERS))
counts = rng.binomial(EVENTS, rates)                  # events per user, shape (REPEATS, USERS)
per_user = counts / EVENTS

p_hat = counts.sum(axis=1) / (USERS * EVENTS)
naive_half = 1.96 * np.sqrt(p_hat * (1 - p_hat) / (USERS * EVENTS))
user_half = T_99 * per_user.std(axis=1, ddof=1) / np.sqrt(USERS)
user_mean = per_user.mean(axis=1)

table = pd.DataFrame({
    "interval": ["naive: 2,000 rows as independent", "user-level: 100 users as the sample"],
    "average half-width (points)": [naive_half.mean() * 100, user_half.mean() * 100],
    "coverage (%)": [(np.abs(p_hat - TRUE) <= naive_half).mean() * 100, (np.abs(user_mean - TRUE) <= user_half).mean() * 100],
})
print(table.round(2).to_string(index=False))
```

**Observed Output:**

```text
                           interval  average half-width (points)  coverage (%)
   naive: 2,000 rows as independent                         1.31         64.92
user-level: 100 users as the sample                         2.70         94.12
```

What to notice:

- **The naive interval is too narrow by about half.** Its average half-width is 1.31 points, the user-level one is 2.70. The naive one pretends to have 2,000 independent pieces of evidence when it has something closer to 100 users' worth.
- **And it fails to cover.** It contains the true rate in **64.92%** of the repetitions, not 95%. The user-level interval gets 94.12%.
- **More events per user would not fix it.** The naive width keeps shrinking as you add events, while the real uncertainty about the *population of users* does not: it is limited by the number of users. To narrow the interval, sample more users.
- **This is the same mistake as ignoring who is in the sample (Module 00), seen from the inside.** The fix is to make the unit of analysis the unit you sampled: the user, the session, the store, the patient.

---

## 6. Hands-On Exercises and Independent Challenge

### Practical Exercises

1. **A mean.** A sample of $n = 64$ has $\bar{x} = 52$ and $s = 8$. Give the 95% interval, using $t = 1.998$ for 63 degrees of freedom.
2. **A rate.** 37 of 500 visitors convert. Give the Wald and the Wilson 95% intervals. Do they differ much here?
3. **A sample size.** How many visitors do you need to estimate a rate near 50% to within $\pm 1.5$ points (95% level)?
4. **Fix the sentence.** A report says "there is a 95% chance that the true mean is between 50 and 54". Rewrite it so that it is correct.
5. **The level.** For a standard error of 1, give the half-widths of the 90%, 95% and 99% intervals (use 1.645, 1.96 and 2.576). How much wider is 99% than 95%?
6. **Overlap.** Group A has $\bar{x} = 10$ and group B has $\bar{x} = 13$, each with a standard error of 1. Do the 95% intervals overlap? Is the difference significant at the 5% level?
7. **A poll.** 400 people are asked and 55% say yes. What is the 95% margin of error?
8. **Clustered rows.** A dashboard reports a 10% rate from 50 users with 40 events each, with an interval of $\pm 1.3$ points from $1.96\sqrt{p(1-p)/2000}$. Why can you not trust it, and what would you do instead?

<details><summary>Answers</summary>

1. $\text{SE} = 8/\sqrt{64} = 1$, so the interval is $52 \pm 1.998 \times 1$, i.e. **50.0 to 54.0**.
2. $\hat{p} = 0.074$. Wald: $0.074 \pm 1.96\sqrt{0.074 \times 0.926/500} = 0.074 \pm 0.0229$, i.e. **5.11% to 9.69%**. Wilson: **5.42% to 10.03%**. They differ by about 0.3 points at each end: with 37 successes both are acceptable, and Wilson's interval is shifted slightly towards 50%.
3. $n = 1.96^2 \times 0.25 / 0.015^2 = 4{,}268.4$, so **4,269** visitors. (Compare $\pm 3$ points at 1,068: halving the margin takes four times the sample.)
4. "The procedure that produced this interval captures the true mean in 95% of repeated samples. This interval is 50 to 54." Another correct form: "values outside 50 to 54 are those a 5% test would reject". The probability statement about this interval needs a prior (Module 06).
5. Half-widths 1.645, 1.96 and 2.576, so full widths 3.29, 3.92 and 5.15. The 99% interval is $2.576/1.96 = 1.31$ times as wide, 31% wider, as the 95% one.
6. The intervals are $10 \pm 1.96 = (8.04, 11.96)$ and $13 \pm 1.96 = (11.04, 14.96)$: they overlap between 11.04 and 11.96. The difference is 3 with standard error $\sqrt{1^2 + 1^2} = 1.414$, so $z = 2.12$ and the interval is $3 \pm 2.77 = (0.23, 5.77)$, which **excludes 0**. The overlap does not settle it.
7. $1.96\sqrt{0.55 \times 0.45/400} = 0.0488$: **about $\pm 4.9$ points**. (The rule of thumb $1/\sqrt{400} = 5$ points is close.)
8. The 2,000 events are not 2,000 independent draws: events from the same user are alike. The real sample size is closer to 50 users. Average each user's events first and build the interval from the 50 user-level rates (as in Workflow 5), or use a cluster-robust method. Expect an interval wider than $\pm 1.3$ points, by an amount that depends on how much users differ in their rates (about twice as wide in Workflow 5).

</details>

### Independent Challenge

The interval for a difference of two means has two common versions. The **pooled** version assumes both groups have the same spread and uses one combined variance. **Welch's** version estimates the spread of each group separately. Build both for four settings (a small group that is noisy, a small group that is quiet, equal sizes with unequal spread, and equal sizes with equal spread), where the true difference is 0, and measure how often each 95% interval contains 0 over 20,000 repetitions. Which version would you use by default, and why?

<details><summary>Architectural Discussion</summary>

A reference simulation (NumPy, pandas and SciPy):

```python
# Independent challenge: the interval for a difference of two means when the groups differ in size and spread. The "pooled"
# interval assumes equal variances; Welch's does not. Coverage of the true difference (0) over 20,000 repetitions.
import numpy as np
import pandas as pd
from scipy import stats

rng = np.random.default_rng(14)
REPEATS = 20_000
rows = []
for label, n1, sd1, n2, sd2 in (
    ("small group is the noisy one", 10, 5.0, 100, 1.0),
    ("small group is the quiet one", 10, 1.0, 100, 5.0),
    ("equal sizes, unequal spread", 50, 5.0, 50, 1.0),
    ("same size and spread", 30, 2.0, 30, 2.0),
):
    a = rng.normal(0, sd1, size=(REPEATS, n1))
    b = rng.normal(0, sd2, size=(REPEATS, n2))
    diff = a.mean(axis=1) - b.mean(axis=1)
    v1, v2 = a.var(axis=1, ddof=1), b.var(axis=1, ddof=1)
    pooled_var = ((n1 - 1) * v1 + (n2 - 1) * v2) / (n1 + n2 - 2)
    pooled_half = stats.t.ppf(0.975, n1 + n2 - 2) * np.sqrt(pooled_var * (1 / n1 + 1 / n2))
    se2 = v1 / n1 + v2 / n2
    df = se2**2 / ((v1 / n1) ** 2 / (n1 - 1) + (v2 / n2) ** 2 / (n2 - 1))
    welch_half = stats.t.ppf(0.975, df) * np.sqrt(se2)
    rows.append({"groups": label, "n1, sd1": f"{n1}, {sd1:g}", "n2, sd2": f"{n2}, {sd2:g}",
                 "pooled t (%)": (np.abs(diff) <= pooled_half).mean() * 100, "Welch (%)": (np.abs(diff) <= welch_half).mean() * 100})
print(pd.DataFrame(rows).round(1).to_string(index=False))
```

```text
                      groups n1, sd1 n2, sd2  pooled t (%)  Welch (%)
small group is the noisy one   10, 5  100, 1          52.0       95.1
small group is the quiet one   10, 1  100, 5         100.0       95.0
 equal sizes, unequal spread   50, 5   50, 1          94.4       94.7
        same size and spread   30, 2   30, 2          94.9       94.9
```

- **When the small group is the noisy one, the pooled interval is far too narrow.** Its coverage is **52.0%**, Welch's is 95.1%. The pooled variance is dominated by the big, quiet group (most of the degrees of freedom): in expectation it is $(9 \times 25 + 99 \times 1)/108 = 3.0$ and the pooled standard error is 0.57, while the true standard error of the difference is $\sqrt{25/10 + 1/100} = 1.58$, about 2.8 times larger.
- **When the small group is the quiet one, the pooled interval is far too wide.** Its coverage is 100.0%: the pooled standard error is 1.59 and the true one is 0.59. That is "safe", but it throws away power you paid for, and a test built on it would miss real differences.
- **With equal sizes the two nearly agree.** At 50 and 50 the pooled and Welch standard errors are the same formula, so only the degrees of freedom differ (94.4% against 94.7%). The pooled assumption only costs you when the groups are unequal in *both* size and spread.
- **Equal sizes and equal spread, the case the pooled formula was made for, gives the same 94.9% either way.** Welch loses almost nothing there, so there is no reason not to use it.
- **The default is Welch.** You can rarely check that two spreads are equal with a small sample, and the cost of assuming it wrongly is large. Check the argument in your library (`scipy.stats.ttest_ind` has an `equal_var` setting) rather than trusting what you remember of its default.
- **Your numbers will differ slightly** with another seed (20,000 repetitions per row, so about $\pm 0.3$ points of noise), but the 52% against 95% gap will not move.

</details>

---

## 7. Common Mistakes and Troubleshooting

- **Saying "95% probability the truth is in the interval".** The 95% belongs to the procedure, not to the one interval you hold. Say "the method captures the true value in 95% of samples", or report a Bayesian interval if that is the statement you want (Module 06).
- **Reading the width as the precision of this one result.** The width is a random quantity computed from the sample. It is a good guide on average, not a guarantee for one sample.
- **Using 1.96 with a small sample.** At $n = 5$ the "95%" interval covers 88% of the time. Use the $t$ multiplier below about 30 observations.
- **Using the Wald interval for a rare event.** With few successes it undercovers, and with none it has zero width. Use Wilson, and look at the expected *count* of successes and failures, not just $n$.
- **Checking whether two error bars overlap.** Overlap does not mean "no difference". Build the interval of the difference.
- **Treating rows as independent units when they come in clusters.** Several rows per user, session, store or patient make the effective sample size much smaller than the row count. Aggregate to the unit you sampled.
- **Using the pooled two-sample formula by default.** It is wrong when the groups differ in both size and spread. Use Welch.
- **Reporting a bare number.** "87%" with no interval and no test size hides how little it may mean. Report the interval and the $n$.
- **Confusing confidence level with importance.** A 99% interval is not "more likely to be true", it is wider. And an interval that excludes 0 still has to be judged on how large the effect is.
- **Confusing the confidence interval with a prediction interval.** The interval for a mean says where the *mean* may be. Individual values scatter about $\sqrt{n}$ times as widely as the mean does.

---

## 8. Operational Validation Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: Your report says "conversion rate 4.8%, 95% interval 4.4% to 5.2%". A colleague says "so there is a 95% chance the true rate is between 4.4% and 5.2%". How do you respond?</strong></summary>

That is the most common misreading, and it is not what the interval promises. The 95% is a property of the method: across many samples like yours, about 95% of the intervals built this way contain the true rate. This interval is fixed, and the true rate is either in it or not. In day-to-day use it is fine to treat the interval as "the range of rates the data cannot rule out", but if you need an actual probability statement about the rate, say what prior you assume and compute a Bayesian interval (Module 06).

</details>

<details><summary><strong>Checkpoint 2: A product has 3 conversions out of 40 visitors. The dashboard shows "7.5% plus or minus 8.2 points" from the textbook formula. What is wrong, and what do you show instead?</strong></summary>

With 3 successes the Wald formula is unreliable: the lower end, $0.075 - 0.082 = -0.007$, is below zero, which is impossible for a rate, and its coverage at such counts is well below 95% (Workflow 1). Use the Wilson interval, which stays inside 0 to 1, and say how few conversions it rests on. Also consider whether 40 visitors is enough to report anything at all.

</details>

<details><summary><strong>Checkpoint 3: Your experiment tool shows 95% intervals of 4.3 to 5.2 for A and 5.1 to 6.0 for B, overlapping slightly, and says "no significant difference". Is it right?</strong></summary>

Not necessarily. Overlapping intervals are compatible with a significant difference (Workflow 3). The tool's verdict is only right if it computed the test on the difference, not on whether the bars touch. Ask for the interval of the difference (B minus A): if it excludes 0, the difference is significant at the 5% level even though the separate intervals overlap.

</details>

### Checkpoint Quiz

1. What exactly does "95%" refer to in a 95% confidence interval?
2. Write the general form of the intervals in this module, and say where 1.96 comes from.
3. Why does the interval for a mean use a $t$ multiplier with a small sample, and what happens if you use 1.96 at $n = 5$?
4. Name the Wald interval's failure for a rare event, and give the interval you would use instead.
5. Two 95% intervals overlap. What can and can you not conclude?

<details><summary>Answers</summary>

1. The procedure: if you repeated the sampling many times and built the interval each time, about 95% of the intervals would contain the true value. It does not say that this interval has a 95% chance of containing it.
2. Estimate plus or minus multiplier times standard error. 1.96 is the point that has 95% of a normal distribution within that many standard deviations of its centre, and the sample mean is close to normal (Module 01).
3. The sample's own spread is a noisy estimate of the true one, so the standard error is sometimes too small. The $t$ multiplier (2.776 at $n = 5$) corrects this exactly for normal data. With 1.96, the interval at $n = 5$ covers about 88% of the time.
4. With few successes the Wald interval undercovers (64% at one expected success in 20) and with none it has zero width. Use Wilson.
5. You cannot conclude that there is no difference: the intervals can overlap and the difference can still be significant. You can conclude something only if they do *not* overlap (then the difference is significant). To settle it, build the interval of the difference.

</details>

---

## 9. Interview Practice

> [!interview]
> What does a 95% confidence interval mean, and what is the common wrong reading?

<details><summary>What a strong answer covers</summary>

- The right reading: the procedure that produced the interval captures the true value in 95% of repeated samples. The probability is about the procedure *before* the data, not about the one interval *after*.
- The wrong reading: "95% probability that the true value lies in this interval". That needs a prior and is a credible interval (Bayesian). Mention the 2014 study in which researchers hardly did better than untrained students on this.
- A way to show you mean it: say how you would check a formula, by simulating samples with a known truth and counting how often the interval captures it (coverage).

</details>

> [!interview]
> An A/B test shows conversion intervals for A and B that overlap. The product manager says the result is inconclusive. Is that right?

<details><summary>What a strong answer covers</summary>

- Overlap of two separate intervals is not the test. The standard error of the difference is $\sqrt{\text{SE}_A^2 + \text{SE}_B^2}$, smaller than $\text{SE}_A + \text{SE}_B$, so the difference can be significant while the intervals overlap (480 against 560 conversions of 10,000 gives a difference interval of 0.18 to 1.42 points).
- Compute the interval of the difference, and look at its *size* as well as whether it excludes 0: a significant 0.2-point uplift may not matter.
- Mention the planning side: how many visitors you need for the margin you care about (Module 05).

</details>

> [!interview]
> Your model scores 87% accuracy on a held-out set of 200 rows. How confident are you, and how many rows would you want?

<details><summary>What a strong answer covers</summary>

- The Wilson interval at 87% on 200 rows is about 82% to 91%, so a half-width of about 4.7 points. The test set is too small to separate two models that differ by one point.
- To get a half-width of 1 point at 87% you need about $1.96^2 \times 0.87 \times 0.13 / 0.01^2 \approx 4{,}345$ rows, and four times more to halve it again.
- The caveats: the interval covers only the sampling of test rows (not shift between training and production data), the rows must be independent (several rows per user shrink the effective $n$), and comparing two models on the same rows should be paired.

</details>

---

> [!cheatsheet] Confidence Intervals — Master Cheat Sheet
> ### 1. Formulas & Multipliers
> - **Large-$n$ Mean:** $\bar{x} \pm z_{0.975} \frac{s}{\sqrt{n}}$ ($z_{0.975} \approx 1.96$).
> - **Small-$n$ Mean:** $\bar{x} \pm t_{n-1,\,0.975} \frac{s}{\sqrt{n}}$ (wider tails account for estimating $\sigma$).
> - **Wilson Score Interval (Proportions):** $\frac{\hat{p} + \frac{z^2}{2n} \pm z\sqrt{\frac{\hat{p}(1-\hat{p})}{n} + \frac{z^2}{4n^2}}}{1 + \frac{z^2}{n}}$ (stays inside $[0, 1]$ and holds $\approx 95\%$ coverage even at small $n$ or extreme $p$).
>
> ### 2. Comparing Two Groups
> - **Difference SE:** $SE(\hat{\theta}_1 - \hat{\theta}_2) = \sqrt{SE_1^2 + SE_2^2}$ (independent groups).
> - **Rule:** Never eyeball overlap between individual 95% CIs; test whether $0$ lies inside $(\hat{\theta}_1 - \hat{\theta}_2) \pm z \cdot SE_{\text{diff}}$.
>
> ### 3. Reporting Checklist
> - [ ] Use Wilson (not Wald) for conversion rates, error rates, or rare events
> - [ ] Verify independence at the user/cluster level before computing $SE$
> - [ ] Report the interval of the *difference* when comparing A vs. B

---

### Try It Live (Browser Python)

Run this pure-Python script comparing Wald vs. Wilson 95% confidence interval coverage on a rare conversion rate ($p = 0.02, n = 50$), and demonstrating two overlapping individual CIs whose difference CI excludes zero:

```python
import math
import random

random.seed(42)

def wald_ci(k, n, z=1.96):
    p = k / n
    se = math.sqrt(p * (1 - p) / n)
    return p - z * se, p + z * se

def wilson_ci(k, n, z=1.96):
    p = k / n
    denom = 1 + z**2 / n
    center = (p + z**2 / (2 * n)) / denom
    half = (z / denom) * math.sqrt(p * (1 - p) / n + z**2 / (4 * n**2))
    return center - half, center + half

# 1. Coverage for p=0.02, n=50 across 5,000 simulated experiments
p_true, n, trials = 0.02, 50, 5000
wald_cov = wilson_cov = 0
for _ in range(trials):
    k = sum(1 for _ in range(n) if random.random() < p_true)
    lo_w, hi_w = wald_ci(k, n)
    lo_s, hi_s = wilson_ci(k, n)
    wald_cov += int(lo_w <= p_true <= hi_w)
    wilson_cov += int(lo_s <= p_true <= hi_s)

print(f"p={p_true}, n={n} | Wald 95% coverage={wald_cov/trials:.3f} | Wilson 95% coverage={wilson_cov/trials:.3f}")

# 2. Overlapping individual CIs vs. CI of the difference
m1, se1 = 10.0, 1.0
m2, se2 = 13.0, 1.0
ci1 = (m1 - 1.96 * se1, m1 + 1.96 * se1)
ci2 = (m2 - 1.96 * se2, m2 + 1.96 * se2)
diff = m2 - m1
se_diff = math.sqrt(se1**2 + se2**2)
ci_diff = (diff - 1.96 * se_diff, diff + 1.96 * se_diff)

print(f"CI 1: ({ci1[0]:.2f}, {ci1[1]:.2f}) | CI 2: ({ci2[0]:.2f}, {ci2[1]:.2f}) -> Overlap? {ci1[1] > ci2[0]}")
print(f"CI of difference (m2 - m1): ({ci_diff[0]:.2f}, {ci_diff[1]:.2f}) -> Excludes 0? {ci_diff[0] > 0}")
```

---

## Interview questions

> [!interview]
> **What is wrong with saying "there is a 95% probability that the true parameter lies inside this specific confidence interval"?**  
> In frequentist statistics, the true parameter $\theta$ is fixed (not random), and the observed interval $[L, U]$ is now fixed as well—so $\theta$ is either inside it (probability 1) or outside it (probability 0). "95% confidence" refers to the *long-run frequency*: if you repeated the sampling and interval construction indefinitely, 95% of those intervals would contain $\theta$. (A Bayesian credible interval is what makes a probability statement about $\theta$ given the data.)

> [!interview]
> **Why does the textbook Wald interval $\hat{p} \pm 1.96\sqrt{\hat{p}(1-\hat{p})/n}$ fail for rare events, and what should you use instead?**  
> When $p$ is near $0$ or $1$ (or $k = 0$), $\hat{p}(1-\hat{p})$ collapses toward zero, shrinking the interval to zero width (or producing impossible bounds outside $[0, 1]$) and causing actual coverage to drop far below 95%. Use the **Wilson score interval**, which keeps bounds inside $[0, 1]$ and maintains near-nominal coverage even for small counts.

> [!interview]
> **Two model accuracy 95% CIs overlap (`[0.81, 0.87]` vs `[0.85, 0.91]`). Does that mean the difference is not statistically significant?**  
> No. Comparing individual 95% CIs for overlap is overly conservative (roughly equivalent to testing at $\alpha \approx 0.005$ when SEs are equal) because $SE_{\text{diff}} = \sqrt{SE_1^2 + SE_2^2} < SE_1 + SE_2$. Always compute the confidence interval of the difference $\hat{\theta}_2 - \hat{\theta}_1$ directly.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Confidence Intervals Quiz](/practice/quiz/ml-stat-confidence-intervals/).

<details>
<summary><strong>1. In a 95% confidence interval, what does the "95%" actually describe?</strong></summary>

The long-run coverage rate of the *procedure* across repeated random samples: 95% of intervals built this way will contain the fixed true parameter.
</details>

<details>
<summary><strong>2. Why is the $t$-multiplier larger than $1.96$ for a small-sample mean?</strong></summary>

Because $\sigma$ is unknown and estimated by the sample standard deviation $s$, adding extra uncertainty in the tails that widens the interval when $n$ is small.
</details>

<details>
<summary><strong>3. What happens to the Wald interval $\hat{p} \pm 1.96\,SE$ if you observe $k = 0$ conversions in $n = 100$ trials?</strong></summary>

$\hat{p} = 0$, so $SE = 0$ and the Wald interval collapses to $[0, 0]$, falsely claiming zero uncertainty. The Wilson interval gives a non-zero upper bound.
</details>

<details>
<summary><strong>4. If two independent groups have standard errors $SE_1 = 3$ and $SE_2 = 4$, what is the standard error of their difference?</strong></summary>

$SE_{\text{diff}} = \sqrt{3^2 + 4^2} = \sqrt{9 + 16} = 5$ (smaller than $3 + 4 = 7$).
</details>

<details>
<summary><strong>5. What happens to confidence interval coverage when you treat 20 correlated events per user as independent draws?</strong></summary>

The naive standard error is too small, so the interval is too narrow and its actual coverage drops well below the advertised 95%.
</details>

<details>
<summary><strong>6. To halve the width of a confidence interval, by what factor must you increase the sample size?</strong></summary>

By a factor of $4$, since interval width is proportional to $1/\sqrt{n}$.
</details>

## Summary

- **Frequentist Meaning:** "95% confidence" describes the long-run capture rate of the procedure, not the probability that one realized interval contains $\theta$.
- **Match Formula to Data:** Use $t$-intervals for small-$n$ means and Wilson score intervals (never Wald) for proportions near 0 or 1.
- **Compare Differences Directly:** Overlapping 95% CIs do not imply non-significance; compute the CI of $\hat{\theta}_1 - \hat{\theta}_2$.
- **Respect Independence:** Cluster at the randomization/user unit before computing standard errors.

## Further Reading and Sources

- [Morey, Hoekstra, Rouder, Lee and Wagenmakers, "The fallacy of placing confidence in confidence intervals", *Psychonomic Bulletin & Review* 23(1):103 to 123 (2016)](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4742505/) — the definition of a confidence interval used in this module, and the three fallacies (fundamental confidence, precision, likelihood). Open access.
- [Hoekstra, Morey, Rouder and Wagenmakers, "Robust misinterpretation of confidence intervals", *Psychonomic Bulletin & Review* 21(5):1157 to 1164 (2014)](https://doi.org/10.3758/s13423-013-0572-3) — the survey of 120 researchers and 442 students; the figures in the case study are from its abstract, and the record was confirmed through Crossref.
- [Binomial proportion confidence interval (Wikipedia)](https://en.wikipedia.org/wiki/Binomial_proportion_confidence_interval) — the Wald interval's inaccurate coverage, zero width at $\hat{p}$ near 0 or 1, and overshoot; the Wilson interval; the comparison of the methods.
- [Brown, Cai and DasGupta, "Interval Estimation for a Binomial Proportion", *Statistical Science* 16(2):101 to 133 (2001)](https://doi.org/10.1214/ss/1009213286) — the paper behind the recommendation: the erratic coverage of the Wald interval, and the alternatives. The record was confirmed through Crossref.

## Next

Continue to **[Module 04: Hypothesis Testing, P-Values and Power](../04-hypothesis-testing-p-values-and-power/README.md)**, which turns the same machinery around: instead of asking which values are compatible with the data, it asks whether one particular value (zero, no effect) is, and how large a sample you need to notice a real effect.
