# Module 01: The Law of Large Numbers and the Central Limit Theorem: Why Averages Work, and When They Do Not

<!-- hero: hld -->
**Track 11: Probability & Statistics for ML · Lesson 2 of 9** · Prerequisites: [Module 00: From Samples to Populations](../00-from-samples-to-populations/README.md)

> [!sixty]
> 1. **LLN gives the destination; CLT gives the wobble.** The Law of Large Numbers says $\bar{X}_n \to \mu$ given a finite mean; the Central Limit Theorem says $\sqrt{n}(\bar{X}_n - \mu) \to \mathcal{N}(0, \sigma^2)$ given finite variance.
> 2. **Skewness delays the bell curve.** The "$n \ge 30$" rule of thumb breaks on skewed metrics like revenue per user; skewness decays at $1/\sqrt{n}$, so heavy-tailed data can need thousands of rows.
> 3. **Heavy tails can break both theorems.** If variance is infinite (e.g., Pareto $\alpha \le 2$), CLT fails; if the mean does not exist (e.g., Cauchy), even LLN fails and averaging does nothing.
> 4. **Dependence shrinks effective sample size.** Correlated observations (multiple events per user, time series) have $n_{\text{eff}} \ll n$, making naive $\sigma/\sqrt{n}$ error bars dangerously narrow.
> 5. **Medians and user-level aggregation rescue failures.** Aggregating to the independent unit (user) fixes correlation, and medians/trimmed means converge even on Cauchy-like tails.

> **Prerequisites:** [Module 00: From Samples to Populations](../00-from-samples-to-populations/README.md).  
> **Estimated Reading Time:** 40 minutes  
> **Target Audience:** Learners who report averages (a conversion rate, a mean error, revenue per user) and need to know why an average can be trusted, how far, and when it cannot

> [!TIP]
> **The Golden Rule of Averages:** **An average settles down only when the draws are independent and the tails are not too heavy, and it settles at a speed: the error shrinks like one over the square root of n, not like one over n.** Before you trust a mean and the "plus or minus 1.96 standard errors" around it, ask three questions: are the draws independent, is there a finite mean and variance, and how skewed is the data compared with how much of it you have?

## Roadmap

Every "$\pm 1.96\,SE$" error bar in ML evaluation and A/B testing rests on the Law of Large Numbers and the Central Limit Theorem. Yet real production metrics—latency, revenue per user, session counts—routinely violate the textbook assumptions of independence, finite variance, or low skewness.

After this lecture you will be able to:
- Separate what the Law of Large Numbers guarantees from what the Central Limit Theorem adds.
- Quantify how skewness slows CLT convergence and why "$n \ge 30$" fails for right-skewed business metrics.
- Identify heavy-tailed distributions (Cauchy, Pareto) where the sample mean fails to converge or loses normal limits.
- Compute effective sample size under cluster correlation and choose robust alternatives (medians, user-level aggregation).

> [!key]
> A sample mean converges to the population mean with $\mathcal{N}(0, \sigma^2/n)$ fluctuations only when draws are independent and have finite variance; skewness slows normal convergence, and correlation inflates true variance beyond $\sigma^2/n$.

<!-- play: ml-ab-power-lab -->

---

## Why This Matters

Almost everything you report is an average: a conversion rate is the mean of zeros and ones, accuracy is the mean of correct and incorrect, a loss is the mean of per-row losses, revenue per user is a mean. Module 00 gave you the formula for the noise of an average, the standard error, and said it was only valid for a fair sample. This module explains **why** the average behaves that way and **where the formula stops being true**.

Two theorems do the work. The **law of large numbers** says where an average ends up: at the true mean. The **central limit theorem** says how it gets there: the leftover error has a bell shape and a spread of $\sigma/\sqrt{n}$. Together they justify every "plus or minus 1.96 standard errors" you will write. They also have conditions, and the conditions are where real projects go wrong: revenue per user has a few whales and a long tail, so a sample of 1,000 users can be far too small for the bell shape to appear; an A/B test run on correlated users does not have as many independent draws as it has rows; and some distributions have no mean at all, so averaging them achieves nothing. A data scientist who knows the conditions knows when to use a mean, when to use a median, and when to simulate.

---

## 1. Architectural Mental Model: Where an Average Settles, and How It Wobbles

> [!model]
> Think of the LLN and CLT as **two gears in a clock**: the LLN is the hour hand that points the sample average steadily toward the true mean $\mu$, while the CLT is the balance wheel that shapes the random jitter around $\mu$ into a bell curve of width $\sigma/\sqrt{n}$. Remove independence or finite variance, and one or both gears slip.

Take a random sample of $n$ values and compute their mean $\bar{X}_n$. Repeat with a new sample and you get a slightly different mean. The mean of a sample is itself a random quantity with a **centre** and a **spread**, and the two theorems describe each.

**Step 1: Check Independence**

```mermaid
flowchart TD
    A["Many draws,<br/>then their average"] --> B{"Are the draws<br/>independent?"}
    B -->|"no"| C["Effective sample is smaller than n.<br/>Shared errors do not cancel"]
    B -->|"yes"| D_next["Proceed to Step 2:<br/>Check mean and variance"]
```

**Step 2: Check Existence of Mean (LLN)**

```mermaid
flowchart TD
    D{"Does a mean exist?"} -->|"no, e.g. Cauchy"| E["Average never settles.<br/>Use median or quantiles"]
    D -->|"yes"| F_next["Proceed to Step 3:<br/>Check finite variance"]
```

**Step 3: Check Finite Variance (CLT)**

```mermaid
flowchart TD
    F{"Is the variance finite?"} -->|"no, e.g. Pareto alpha 1.5"| G["LLN holds, but slowly<br/>and not as a bell curve"]
    F -->|"yes"| H["CLT: bell-shaped, spread sigma/sqrt(n).<br/>Sample size needed depends on skew"]
```

### The Two Statements

Let $X_1, X_2, \dots$ be independent draws from the same distribution with mean $\mu$ and (for the second statement) standard deviation $\sigma$.

**Law of large numbers.** The sample mean gets close to the true mean and stays close as $n$ grows:

$$\bar{X}_n \longrightarrow \mu \quad \text{as } n \to \infty$$

It needs a finite mean; it does not need a finite variance.

**Central limit theorem.** The error of the sample mean, measured in standard errors, looks like a standard normal variable:

$$\frac{\bar{X}_n - \mu}{\sigma/\sqrt{n}} \;\approx\; N(0, 1) \quad \text{for large } n$$

so $\bar{X}_n$ is roughly normal with centre $\mu$ and spread $\sigma/\sqrt{n}$, **whatever the shape of the data**, as long as the variance is finite. This is what makes "$\bar{x} \pm 1.96\,SE$" a 95% range, and why Module 00's standard error has a $\sqrt{n}$ in it.

| | Law of large numbers | Central limit theorem |
| :--- | :--- | :--- |
| It answers | Where does the average end up? | How far from there is it, and with what shape? |
| It needs | Independent draws, a finite mean | Independent draws, a finite mean and a finite variance |
| It promises | $\bar{X}_n$ approaches $\mu$ | $\bar{X}_n$ is about $N(\mu, \sigma^2/n)$ |
| It does **not** promise | That a short run evens out (see "Common Mistakes") | That the data are normal, or that $n = 30$ is enough |

### How Quickly the Bell Appears

The data keep their own shape; it is the **average** that becomes bell-shaped. How fast depends on how lopsided the data are. For independent draws the **skewness** of the mean is the skewness of one draw divided by $\sqrt{n}$:

$$\text{skew}(\bar{X}_n) = \frac{\text{skew}(X)}{\sqrt{n}}$$

An exponential variable has skewness 2, so the mean of 30 has skewness $2/\sqrt{30} = 0.37$: still visibly lopsided, which is why the 95% range is not yet 95% (Workflow 1). A lognormal variable with a large spread has a skewness in the tens, and it needs thousands of draws (Workflow 2). The error of the normal approximation is bounded in terms of the third moment of the data, so strongly skewed data are slow to converge, and the theorem is weakest in the tails, exactly where a 95% range lives.

For a **proportion** the data are zeros and ones, so $\hat{p} \approx N\bigl(p,\; p(1-p)/n\bigr)$. A common guideline is that both $np$ and $n(1-p)$ should be at least about 10; a rate of 0.1% needs far more than 1,000 rows before the normal range is believable.

---

## 2. Systematic Reference and Comparison Grids

### What an Average Does for Different Distributions

| Distribution | Mean exists? | Variance exists? | What the average of $n$ draws does |
| :--- | :--- | :--- | :--- |
| Fair die, uniform, Bernoulli | Yes | Yes | Settles at $\mu$; bell-shaped quickly, since the data are not skewed |
| Exponential (waiting times) | Yes | Yes | Settles; skewness 2, so the bell needs a couple of hundred draws |
| Lognormal (incomes, prices, session lengths) | Yes | Yes | Settles, but slowly: heavy right tail, so the bell can need thousands to tens of thousands of draws |
| Pareto with $\alpha = 3$ | Yes | Yes | Settles at the usual $1/\sqrt{n}$ rate, but the tails are heavy, so coverage is still low at $n = 200$ |
| Pareto with $\alpha = 1.5$ | Yes (3) | **No** | Settles, but the spread shrinks like $n^{-1/3}$ and the shape is not normal: the 95% range is wrong at any affordable $n$ |
| Cauchy | **No** | No | **Never settles**: the average of $n$ draws has the same distribution as one draw |

### What to Do When the Conditions Fail

> [!pitfall]
> **The "$n \ge 30$" Myth on Skewed Revenue:** Applying $\bar{x} \pm 1.96\,s/\sqrt{n}$ to $n = 50$ lognormal purchase amounts (where a few whales drive most revenue) yields coverage well below 95%—the lower tail is too short and the upper tail misses extreme buyers. Always check skewness or bootstrap when tails are asymmetric.

| Problem | Sign | What to do |
| :--- | :--- | :--- |
| Dependent draws | Rows from the same user, device or week; a time series | Count independent units, not rows; aggregate to the unit before averaging; use methods built for dependence |
| Heavy right tail | A mean far above the median; a few huge values | Look at the distribution first; compare the mean and the median; use the bootstrap (Module 07) or a log scale; report quantiles |
| No mean (Cauchy-like) | The mean jumps whenever an extreme value arrives | Use the median or other quantiles |
| Small $n$ for the skew | The skewness of the mean, $\text{skew}/\sqrt{n}$, is not small | Simulate the coverage, as the workflows do, before believing "plus or minus 1.96" |
| Shared bias | Every guess or measurement errs the same way | Averaging cannot help: fix the source (Module 00) |

---

## 3. Real Case Study: Galton's Ox, and a Crowd That Averaged Out Its Errors

In 1906 Francis Galton collected the entry cards of a weight-judging competition at a livestock fair in the west of England. Visitors paid sixpence for a numbered card on which they wrote an estimate of what a particular fat ox would weigh after it had been slaughtered and dressed. Galton published the result in the journal *Nature* on 7 March 1907 under the title "Vox Populi". In 2014 the economist Kenneth Wallis re-examined Galton's worksheets and corrected some arithmetic in the published account. The facts below come from Wallis's paper, which quotes Galton, and from Wikipedia's article on the wisdom of the crowd.

| What | Detail |
| :--- | :--- |
| The data | After weeding out 13 defective or illegible cards, **787** entries remained |
| What Galton published | "The middlemost estimate is 1207 lb., and the weight of the dressed ox proved to be 1198 lb.; so the vox populi was in this case 9 lb., or 0.8 per cent. of the whole weight too high" |
| What Wallis found in the worksheets | The median of 787 entries is the 394th in the ranked list, **1,208 lb**. The organiser's letter gave the weight as 10 cwt, 2 qr and 21 lb, which is **1,197 lb**. So the median was 11 lb (about 0.9%) too high, and the published 9 lb came from a slip in copying a digit |
| How scattered the guesses were | The first and third quartiles (the 197th and 591st entries) were **1,162 lb and 1,236 lb**: the middle half of the guesses lay within about 3% of the true weight on each side, and butchers and farmers were among the guessers |
| The mean | Galton reported the mean of all the figures as **1,197 lb** in a reply a week later, which is exactly the true weight; Wallis's abstract calls it "the mean forecast here exactly coinciding with the outcome" |
| The caveat | Wikipedia notes that averaging removes random errors but not systematic errors that affect the whole crowd in the same way, and that noise cancellation assumes the individual judgments are independent |

```mermaid
flowchart TD
    A["787 separate guesses<br/>each 3% or more off"] --> B["Random errors<br/>point both ways"]
    A --> E["If every guess leaned<br/>the same way"]
    B --> C["They cancel<br/>in the average"]
    E --> F["The average would<br/>lean the same way"]
    C --> D["Mean 1,197 lb<br/>true weight 1,197 lb"]
```

### What to Take From It

1. **This is the law of large numbers at work.** Each guess is noisy, but the average of many independent guesses settles at the crowd's *expected guess*. Here that happened to be the true weight, because the crowd had no shared lean. The law guarantees the settling, not that the place it settles is the truth: that is the bias question of Module 00.
2. **The mean and the median of the same 787 numbers differ by 11 lb.** Neither is wrong. The median resists extreme guesses; the mean uses every value and was closer here. When the data are lopsided, the two answer slightly different questions, and Galton's reply reports both.
3. **A famous result had arithmetic slips.** A digit changed in the published median and outcome, and nobody noticed for over a century. A claim you rely on, including a case study, is worth re-deriving from the raw numbers, which is what the worksheets allowed.

---

## 4. Averages, Heavy Tails and Coverage, in Four Languages (`carousel`)

The program does **not** use real data. It runs three experiments with a small fixed random generator (the state times 48271, modulo $2^{31}-1$, written out in every language so that all four draw the same numbers and print the same text). First, the mean of $n$ rolls of a fair die, once along a single run up to $n = 100{,}000$ and then averaged over 300 runs, to see the $1/\sqrt{n}$ shrinkage. Second, the same for a **Cauchy** distribution, which has no mean, comparing the average with the median. Third, a table of how often "mean plus or minus 1.96 standard errors" contains the true mean, for a uniform, an exponential and a heavy-tailed Pareto distribution (shape $\alpha = 1.5$, so the mean is 3 and the variance is infinite), with samples of 5, 30 and 200.

````carousel
```python
"""Averages settle down, and take a bell shape, only when the draws are independent and the tails are not too heavy.

Three experiments with a small fixed random generator (the same one in every language):
1. the law of large numbers: the mean of n rolls of a fair die, and of n draws from a Cauchy distribution;
2. how often "mean +/- 1.96 standard errors" contains the true mean, for three distributions and three sample sizes.
"""
import math

MODULUS = 2_147_483_647
state = 987_654_321


def uniform():
    """The next number of a small, fixed random generator, strictly between 0 and 1."""
    global state
    state = state * 48271 % MODULUS
    return state / MODULUS


# 1. a fair die: the average settles near 3.5, and the distance from it shrinks like 1 / sqrt(n)
print("one run: the mean of n rolls of a fair die (true mean 3.5):")
total = 0
rolls = 0
for n in (10, 100, 1_000, 10_000, 100_000):
    while rolls < n:
        total += 1 + int(6 * uniform())
        rolls += 1
    print(f"  n = {n:7d}: mean {total / n:.4f}, distance from 3.5 {abs(total / n - 3.5):.4f}")

RUNS = 300
print(f"{RUNS} runs: the average distance of the mean from 3.5, and that distance x sqrt(n):")
distance = {10: 0.0, 100: 0.0, 1_000: 0.0}
for _ in range(RUNS):
    total = 0
    for roll in range(1, 1_001):
        total += 1 + int(6 * uniform())
        if roll in distance:
            distance[roll] += abs(total / roll - 3.5)
for n, added in distance.items():
    print(f"  n = {n:7d}: average distance {added / RUNS:.4f}, x sqrt(n) {added / RUNS * math.sqrt(n):.3f}")

# a Cauchy distribution has no mean: its average does not settle, but its median does
print("the mean and the median of n Cauchy draws (the true median is 0):")
draws = []
for n in (10, 100, 1_000, 10_000, 100_000):
    while len(draws) < n:
        draws.append(math.tan(math.pi * (uniform() - 0.5)))
    middle = sorted(draws)[n // 2]
    print(f"  n = {n:7d}: mean {sum(draws) / n:9.3f}, median {middle:7.3f}")


# 2. does mean +/- 1.96 standard errors contain the true mean?
def uniform_draw():
    return uniform()


def exponential_draw():
    return -math.log(1 - uniform())


def pareto_draw():
    return (1 - uniform()) ** (-1 / 1.5)


cases = [("uniform (0, 1)", uniform_draw, 0.5), ("exponential (mean 1)", exponential_draw, 1.0),
         ("Pareto (alpha 1.5, mean 3)", pareto_draw, 3.0)]
sizes = (5, 30, 200)
SAMPLES = 400
print(f"how often mean +/- 1.96 standard errors contains the true mean ({SAMPLES} samples per cell):")
print(f"  {'distribution':28s}" + "".join(f"n = {n:<4d} " for n in sizes))
for name, draw, truth in cases:
    row = []
    for n in sizes:
        covered = 0
        for _ in range(SAMPLES):
            values = [draw() for _ in range(n)]
            mean = sum(values) / n
            s = math.sqrt(sum((v - mean) ** 2 for v in values) / (n - 1))
            if abs(mean - truth) <= 1.96 * s / math.sqrt(n):
                covered += 1
        row.append(f"{covered / SAMPLES * 100:6.2f}% ")
    print(f"  {name:28s}" + " ".join(row))
```

<!-- slide -->

```typescript
// Averages settle down, and take a bell shape, only when the draws are independent and the tails are
// not too heavy (the same program as the Python tab). A small fixed random generator is used so that
// every language draws the same numbers.
const MODULUS = 2_147_483_647;
let state = 987_654_321;

// The next number of a small, fixed random generator, strictly between 0 and 1.
function uniform(): number {
  state = (state * 48271) % MODULUS;
  return state / MODULUS;
}

// 1. a fair die: the average settles near 3.5, and the distance from it shrinks like 1 / sqrt(n)
console.log("one run: the mean of n rolls of a fair die (true mean 3.5):");
let total = 0;
let rolls = 0;
for (const n of [10, 100, 1_000, 10_000, 100_000]) {
  while (rolls < n) {
    total += 1 + Math.floor(6 * uniform());
    rolls++;
  }
  console.log(`  n = ${String(n).padStart(7)}: mean ${(total / n).toFixed(4)}, ` +
    `distance from 3.5 ${Math.abs(total / n - 3.5).toFixed(4)}`);
}

const RUNS = 300;
console.log(`${RUNS} runs: the average distance of the mean from 3.5, and that distance x sqrt(n):`);
const distance = new Map<number, number>([[10, 0], [100, 0], [1_000, 0]]);
for (let r = 0; r < RUNS; r++) {
  total = 0;
  for (let roll = 1; roll <= 1_000; roll++) {
    total += 1 + Math.floor(6 * uniform());
    if (distance.has(roll)) distance.set(roll, distance.get(roll)! + Math.abs(total / roll - 3.5));
  }
}
for (const [n, added] of distance) {
  console.log(`  n = ${String(n).padStart(7)}: average distance ${(added / RUNS).toFixed(4)}, ` +
    `x sqrt(n) ${((added / RUNS) * Math.sqrt(n)).toFixed(3)}`);
}

// a Cauchy distribution has no mean: its average does not settle, but its median does
console.log("the mean and the median of n Cauchy draws (the true median is 0):");
const draws: number[] = [];
for (const n of [10, 100, 1_000, 10_000, 100_000]) {
  while (draws.length < n) draws.push(Math.tan(Math.PI * (uniform() - 0.5)));
  const middle = [...draws].sort((a, b) => a - b)[Math.floor(n / 2)];
  const mean = draws.reduce((a, b) => a + b, 0) / n;
  console.log(`  n = ${String(n).padStart(7)}: mean ${mean.toFixed(3).padStart(9)}, median ${middle.toFixed(3).padStart(7)}`);
}

// 2. does mean +/- 1.96 standard errors contain the true mean?
const cases: [string, () => number, number][] = [
  ["uniform (0, 1)", () => uniform(), 0.5],
  ["exponential (mean 1)", () => -Math.log(1 - uniform()), 1.0],
  ["Pareto (alpha 1.5, mean 3)", () => Math.pow(1 - uniform(), -1 / 1.5), 3.0],
];
const sizes = [5, 30, 200];
const SAMPLES = 400;
console.log(`how often mean +/- 1.96 standard errors contains the true mean (${SAMPLES} samples per cell):`);
console.log("  " + "distribution".padEnd(28) + sizes.map((n) => `n = ${String(n).padEnd(4)} `).join(""));
for (const [name, draw, truth] of cases) {
  const row: string[] = [];
  for (const n of sizes) {
    let covered = 0;
    for (let k = 0; k < SAMPLES; k++) {
      const values = Array.from({ length: n }, () => draw());
      const mean = values.reduce((a, b) => a + b, 0) / n;
      const s = Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / (n - 1));
      if (Math.abs(mean - truth) <= (1.96 * s) / Math.sqrt(n)) covered++;
    }
    row.push(`${((covered / SAMPLES) * 100).toFixed(2).padStart(6)}% `);
  }
  console.log("  " + name.padEnd(28) + row.join(" "));
}
```

<!-- slide -->

```go
// Averages settle down, and take a bell shape, only when the draws are independent and the tails are
// not too heavy (the same program as the Python tab). A small fixed random generator is used so that
// every language draws the same numbers.
package main

import (
	"fmt"
	"math"
	"sort"
	"strings"
)

const modulus int64 = 2147483647

var state int64 = 987654321

// uniform returns the next number of a small, fixed random generator, strictly between 0 and 1.
func uniform() float64 {
	state = state * 48271 % modulus
	return float64(state) / float64(modulus)
}

func main() {
	// 1. a fair die: the average settles near 3.5, and the distance from it shrinks like 1 / sqrt(n)
	fmt.Println("one run: the mean of n rolls of a fair die (true mean 3.5):")
	total, rolls := 0, 0
	for _, n := range []int{10, 100, 1000, 10000, 100000} {
		for rolls < n {
			total += 1 + int(6*uniform())
			rolls++
		}
		mean := float64(total) / float64(n)
		fmt.Printf("  n = %7d: mean %.4f, distance from 3.5 %.4f\n", n, mean, math.Abs(mean-3.5))
	}

	const runs = 300
	fmt.Printf("%d runs: the average distance of the mean from 3.5, and that distance x sqrt(n):\n", runs)
	distance := map[int]float64{10: 0, 100: 0, 1000: 0}
	for r := 0; r < runs; r++ {
		total = 0
		for roll := 1; roll <= 1000; roll++ {
			total += 1 + int(6*uniform())
			if _, ok := distance[roll]; ok {
				distance[roll] += math.Abs(float64(total)/float64(roll) - 3.5)
			}
		}
	}
	for _, n := range []int{10, 100, 1000} {
		average := distance[n] / runs
		fmt.Printf("  n = %7d: average distance %.4f, x sqrt(n) %.3f\n", n, average, average*math.Sqrt(float64(n)))
	}

	// a Cauchy distribution has no mean: its average does not settle, but its median does
	fmt.Println("the mean and the median of n Cauchy draws (the true median is 0):")
	var draws []float64
	for _, n := range []int{10, 100, 1000, 10000, 100000} {
		for len(draws) < n {
			draws = append(draws, math.Tan(math.Pi*(uniform()-0.5)))
		}
		sorted := append([]float64(nil), draws...)
		sort.Float64s(sorted)
		sum := 0.0
		for _, d := range draws {
			sum += d
		}
		fmt.Printf("  n = %7d: mean %9.3f, median %7.3f\n", n, sum/float64(n), sorted[n/2])
	}

	// 2. does mean +/- 1.96 standard errors contain the true mean?
	type kind struct {
		name  string
		draw  func() float64
		truth float64
	}
	cases := []kind{
		{"uniform (0, 1)", uniform, 0.5},
		{"exponential (mean 1)", func() float64 { return -math.Log(1 - uniform()) }, 1.0},
		{"Pareto (alpha 1.5, mean 3)", func() float64 { return math.Pow(1-uniform(), -1/1.5) }, 3.0},
	}
	sizes := []int{5, 30, 200}
	const samples = 400
	fmt.Printf("how often mean +/- 1.96 standard errors contains the true mean (%d samples per cell):\n", samples)
	header := fmt.Sprintf("  %-28s", "distribution")
	for _, n := range sizes {
		header += fmt.Sprintf("n = %-4d ", n)
	}
	fmt.Println(header)
	for _, c := range cases {
		row := make([]string, 0, len(sizes))
		for _, n := range sizes {
			covered := 0
			for k := 0; k < samples; k++ {
				values := make([]float64, n)
				sum := 0.0
				for i := range values {
					values[i] = c.draw()
					sum += values[i]
				}
				mean := sum / float64(n)
				squares := 0.0
				for _, v := range values {
					squares += (v - mean) * (v - mean)
				}
				s := math.Sqrt(squares / float64(n-1))
				if math.Abs(mean-c.truth) <= 1.96*s/math.Sqrt(float64(n)) {
					covered++
				}
			}
			row = append(row, fmt.Sprintf("%6.2f%% ", float64(covered)/samples*100))
		}
		fmt.Printf("  %-28s%s\n", c.name, strings.Join(row, " "))
	}
}
```

<!-- slide -->

```csharp
// Averages settle down, and take a bell shape, only when the draws are independent and the tails are
// not too heavy (the same program as the Python tab). A small fixed random generator is used so that
// every language draws the same numbers.
using System;
using System.Collections.Generic;
using System.Linq;

const long Modulus = 2_147_483_647;
long state = 987_654_321;

// The next number of a small, fixed random generator, strictly between 0 and 1.
double Uniform()
{
    state = state * 48271 % Modulus;
    return (double)state / Modulus;
}

// 1. a fair die: the average settles near 3.5, and the distance from it shrinks like 1 / sqrt(n)
Console.WriteLine("one run: the mean of n rolls of a fair die (true mean 3.5):");
long total = 0;
int rolls = 0;
foreach (int n in new[] { 10, 100, 1_000, 10_000, 100_000 })
{
    while (rolls < n)
    {
        total += 1 + (int)(6 * Uniform());
        rolls++;
    }
    double mean = (double)total / n;
    Console.WriteLine($"  n = {n,7}: mean {mean:F4}, distance from 3.5 {Math.Abs(mean - 3.5):F4}");
}

const int Runs = 300;
Console.WriteLine($"{Runs} runs: the average distance of the mean from 3.5, and that distance x sqrt(n):");
var distance = new Dictionary<int, double> { [10] = 0, [100] = 0, [1_000] = 0 };
for (int r = 0; r < Runs; r++)
{
    total = 0;
    for (int roll = 1; roll <= 1_000; roll++)
    {
        total += 1 + (int)(6 * Uniform());
        if (distance.ContainsKey(roll)) distance[roll] += Math.Abs((double)total / roll - 3.5);
    }
}
foreach (var (n, added) in distance)
{
    double average = added / Runs;
    Console.WriteLine($"  n = {n,7}: average distance {average:F4}, x sqrt(n) {average * Math.Sqrt(n):F3}");
}

// a Cauchy distribution has no mean: its average does not settle, but its median does
Console.WriteLine("the mean and the median of n Cauchy draws (the true median is 0):");
var draws = new List<double>();
foreach (int n in new[] { 10, 100, 1_000, 10_000, 100_000 })
{
    while (draws.Count < n) draws.Add(Math.Tan(Math.PI * (Uniform() - 0.5)));
    var sorted = draws.OrderBy(d => d).ToList();
    Console.WriteLine($"  n = {n,7}: mean {draws.Sum() / n,9:F3}, median {sorted[n / 2],7:F3}");
}

// 2. does mean +/- 1.96 standard errors contain the true mean?
var cases = new (string Name, Func<double> Draw, double Truth)[]
{
    ("uniform (0, 1)", Uniform, 0.5),
    ("exponential (mean 1)", () => -Math.Log(1 - Uniform()), 1.0),
    ("Pareto (alpha 1.5, mean 3)", () => Math.Pow(1 - Uniform(), -1 / 1.5), 3.0),
};
int[] sizes = { 5, 30, 200 };
const int Samples = 400;
Console.WriteLine($"how often mean +/- 1.96 standard errors contains the true mean ({Samples} samples per cell):");
Console.WriteLine("  " + "distribution".PadRight(28) + string.Concat(sizes.Select(n => $"n = {n,-4} ")));
foreach (var (name, draw, truth) in cases)
{
    var row = new List<string>();
    foreach (int n in sizes)
    {
        int covered = 0;
        for (int k = 0; k < Samples; k++)
        {
            var values = new double[n];
            for (int i = 0; i < n; i++) values[i] = draw();
            double mean = values.Sum() / n;
            double s = Math.Sqrt(values.Sum(v => (v - mean) * (v - mean)) / (n - 1));
            if (Math.Abs(mean - truth) <= 1.96 * s / Math.Sqrt(n)) covered++;
        }
        row.Add($"{(double)covered / Samples * 100,6:F2}% ");
    }
    Console.WriteLine("  " + name.PadRight(28) + string.Join(" ", row));
}
```
````

**Observed output (identical in Python 3.13.14, Node 24, Go 1.22 and .NET 10):**

```text
one run: the mean of n rolls of a fair die (true mean 3.5):
  n =      10: mean 3.5000, distance from 3.5 0.0000
  n =     100: mean 3.6300, distance from 3.5 0.1300
  n =    1000: mean 3.6120, distance from 3.5 0.1120
  n =   10000: mean 3.5414, distance from 3.5 0.0414
  n =  100000: mean 3.5030, distance from 3.5 0.0030
300 runs: the average distance of the mean from 3.5, and that distance x sqrt(n):
  n =      10: average distance 0.4060, x sqrt(n) 1.284
  n =     100: average distance 0.1468, x sqrt(n) 1.468
  n =    1000: average distance 0.0435, x sqrt(n) 1.376
the mean and the median of n Cauchy draws (the true median is 0):
  n =      10: mean    -1.887, median   0.211
  n =     100: mean    -0.591, median   0.148
  n =    1000: mean     1.382, median   0.031
  n =   10000: mean     0.516, median  -0.001
  n =  100000: mean     1.871, median   0.007
how often mean +/- 1.96 standard errors contains the true mean (400 samples per cell):
  distribution                n = 5    n = 30   n = 200  
  uniform (0, 1)               85.00%   94.00%   96.00% 
  exponential (mean 1)         78.75%   89.00%   95.00% 
  Pareto (alpha 1.5, mean 3)   51.50%   65.25%   71.25% 
```

What to notice:

- **A single run settles, but not in a straight line.** The die's mean is 3.5000 after 10 rolls by luck, 3.63 after 100, 3.612 after 1,000, and then 3.5414 and 3.5030. The path wanders, and only the long-run trend is guaranteed.
- **Averaged over 300 runs the shrinkage is clear.** The typical distance from 3.5 is 0.4060, 0.1468 and 0.0435 for $n = 10, 100, 1000$: each tenfold increase divides it by about $\sqrt{10} \approx 3.2$ (the ratios are 2.8 and 3.4). Multiplying by $\sqrt{n}$ gives 1.28, 1.47 and 1.38, roughly constant: it is close to $0.8\,\sigma = 0.8 \times 1.71 = 1.36$, the average size of a bell-shaped error of spread $\sigma$.
- **The Cauchy average never settles.** Its values after 10, 100, 1,000, 10,000 and 100,000 draws are -1.887, -0.591, 1.382, 0.516 and 1.871: the last is no closer to 0 than the first. The **median** of the same draws goes to 0 (0.211, 0.148, 0.031, -0.001, 0.007).
- **Coverage depends on the distribution.** For the uniform the 95% range is about right from $n = 30$. For the exponential it is 78.75%, 89.00% and 95.00%: a sample of 30 is not enough for a skewed variable. For the heavy-tailed Pareto it is **51.50%, 65.25% and 71.25%**: the range is wrong by a wide margin at every size in the table. (Each cell is 400 samples, so it carries about one point of noise at 95%.)

---

## 5. Practical Hands-On Verification Workflows (Python 3.13, NumPy 2.5.5, pandas 3.1.2)

### Workflow 1: The Shape of the Mean Becomes a Bell Slowly

```python
# Workflow 1: the shape of the sample mean. Draw from a skewed distribution (exponential, mean 1, sd 1, skewness 2)
# and look at the distribution of the mean of n draws. A normal curve has 2.5% beyond 1.96 sd on each side.
import numpy as np
import pandas as pd

rng = np.random.default_rng(11)
rows = []
for n in (1, 5, 30, 200):
    means = rng.exponential(1.0, size=(20_000, n)).mean(axis=1)  # 20,000 samples of size n
    rows.append({
        "n": n,
        "sd of the mean": means.std(ddof=1),
        "theory 1/sqrt(n)": 1 / np.sqrt(n),
        "skewness": pd.Series(means).skew(),
        "theory 2/sqrt(n)": 2 / np.sqrt(n),
        "below -1.96 sd": np.mean(means < 1.0 - 1.96 / np.sqrt(n)),
        "above +1.96 sd": np.mean(means > 1.0 + 1.96 / np.sqrt(n)),
    })
print(pd.DataFrame(rows).round(3).to_string(index=False))
```

**Observed Output:**

```text
  n  sd of the mean  theory 1/sqrt(n)  skewness  theory 2/sqrt(n)  below -1.96 sd  above +1.96 sd
  1           0.991             1.000     1.968             2.000           0.000           0.050
  5           0.454             0.447     0.902             0.894           0.000           0.045
 30           0.183             0.183     0.380             0.365           0.013           0.033
200           0.071             0.071     0.126             0.141           0.022           0.028
```

- **The spread of the mean follows the formula** (0.454 against 0.447 at $n = 5$; 0.071 against 0.071 at $n = 200$).
- **The skewness of the mean follows $2/\sqrt{n}$**: 0.902 against 0.894 at $n = 5$, 0.380 against 0.365 at $n = 30$, 0.126 against 0.141 at $n = 200$. It falls, but only like $1/\sqrt{n}$.
- **The tails show the lopsidedness.** A normal curve has 2.5% beyond 1.96 standard deviations on each side. At $n = 5$ the mean has 0% below and 4.5% above; at $n = 30$ it is 1.3% and 3.3%; at $n = 200$ it is 2.2% and 2.8%, nearly even. A range that is symmetric around the mean ($\pm 1.96$) is therefore too short on the heavy side at small $n$, which is where the 89% in the program comes from.

### Workflow 2: How Big Is "Big Enough" for a Skewed Variable?

```python
# Workflow 2: how big is "big enough"? How often mean +/- 1.96 standard errors contains the true mean
# for a skewed distribution (lognormal with sigma 1, true mean exp(0.5)), as the sample grows.
import numpy as np
import pandas as pd

rng = np.random.default_rng(12)
truth = np.exp(0.5)
rows = []
for n in (10, 30, 100, 1_000, 10_000):
    samples = 2_000
    covered = 0
    for _ in range(samples):
        x = rng.lognormal(mean=0.0, sigma=1.0, size=n)
        se = x.std(ddof=1) / np.sqrt(n)
        covered += abs(x.mean() - truth) <= 1.96 * se
    rows.append({"n": n, "samples": samples, "covers the truth": covered / samples})
print(pd.DataFrame(rows).round(3).to_string(index=False))
```

**Observed Output:**

```text
    n  samples  covers the truth
   10     2000             0.802
   30     2000             0.856
  100     2000             0.916
 1000     2000             0.952
10000     2000             0.946
```

- **For a lognormal variable with spread 1 the 95% range is 80% at $n = 10$, 86% at 30, 92% at 100, and 95% from $n = 1{,}000$.** (Each row is 2,000 samples, about half a point of noise.)
- **"$n \geq 30$ is enough" is not a law.** It holds for mild data; for this variable it is off by a factor of about thirty. The independent challenge below makes the data more skewed and finds the size that needs tens of thousands.

### Workflow 3: When the Average Does Not Shrink

```python
# Workflow 3: when the mean does not settle. The spread of the sample mean (the inter-quartile range of 2,000
# sample means) for three distributions, as n grows by a factor of 100 each step.
import numpy as np
import pandas as pd

rng = np.random.default_rng(13)


def spread_of_mean(draw, n, samples=2_000):
    means = np.array([draw(n).mean() for _ in range(samples)])
    q1, q3 = np.percentile(means, [25, 75])
    return q3 - q1


distributions = {
    "Cauchy (no mean)": lambda n: rng.standard_cauchy(n),
    "Pareto, alpha 1.5 (infinite variance)": lambda n: 1 + rng.pareto(1.5, n),
    "Pareto, alpha 3 (finite variance)": lambda n: 1 + rng.pareto(3.0, n),
}
rows = []
for name, draw in distributions.items():
    a, b, c = (spread_of_mean(draw, n) for n in (1, 100, 10_000))
    rows.append({"distribution": name, "n = 1": a, "n = 100": b, "n = 10,000": c, "n=100 / n=1": b / a, "n=10,000 / n=100": c / b})
print(pd.DataFrame(rows).round(3).to_string(index=False))
print("a finite variance shrinks the spread by 100^-0.5 = 0.100 for each factor of 100; Cauchy does not shrink; "
      f"alpha 1.5 shrinks by about 100^(1/1.5 - 1) = {100 ** (1 / 1.5 - 1):.3f}")
```

**Observed Output:**

```text
                         distribution  n = 1  n = 100  n = 10,000  n=100 / n=1  n=10,000 / n=100
                     Cauchy (no mean)  1.938    2.138       1.937        1.103             0.906
Pareto, alpha 1.5 (infinite variance)  1.286    0.712       0.177        0.554             0.248
    Pareto, alpha 3 (finite variance)  0.516    0.104       0.011        0.202             0.104
a finite variance shrinks the spread by 100^-0.5 = 0.100 for each factor of 100; Cauchy does not shrink; alpha 1.5 shrinks by about 100^(1/1.5 - 1) = 0.215
```

- **Cauchy: the spread of the mean stays at about 2**, the inter-quartile range of one Cauchy draw (1.938, 2.138, 1.937 for $n = 1, 100, 10{,}000$; the differences are noise). Averaging 10,000 draws is no better than taking one.
- **Pareto with $\alpha = 3$ has a finite variance, and its spread shrinks by about $0.1$ for every hundredfold increase in $n$** (0.202 and 0.104), as $1/\sqrt{n}$ predicts.
- **Pareto with $\alpha = 1.5$ has a mean but no variance: it still shrinks, but more slowly**, and the ratios (0.554, then 0.248) approach the predicted 0.215 as $n$ grows. The same mean is reached with far more data, and the bell shape is not the right model for the error.
- **The spread here is the inter-quartile range**, not the standard deviation, because for these distributions the standard deviation is infinite or undefined: a sign that the usual summary has stopped being the right one.

---

## 6. Hands-On Exercises and Independent Challenge

### Practical Exercises

1. **Standard error of a die.** The standard deviation of one fair die roll is $\sqrt{35/12} \approx 1.71$. What is the standard error of the mean of 100 rolls, and of 10,000 rolls?
2. **How many rolls?** How many rolls are needed for the mean to be within 0.05 of 3.5 in about 95% of runs?
3. **Predict, then check.** In the program, change the Pareto shape from 1.5 to 3 (and the true mean from 3 to 1.5). The variance is now finite. Will the coverage at $n = 200$ reach 95%?
4. **A revenue column.** In a sample of 200 users, revenue has a mean of 40 and a median of 5, with a few users above 5,000. Is "mean plus or minus 1.96 standard errors" safe? What would you do?
5. **Galton's numbers.** With the corrected figures (median 1,208 lb, true weight 1,197 lb), what is the error of the median in pounds and as a percentage?
6. **The gambler's fallacy.** A fair coin has landed heads ten times in a row. Is tails now more likely? What does the law of large numbers say about the count of heads minus tails, and about the proportion of heads?

<details><summary>Answers</summary>

1. $1.71 / \sqrt{100} = 0.171$ and $1.71 / \sqrt{10{,}000} = 0.0171$. A hundredfold larger sample divides it by 10.
2. $n \approx (1.96 \times 1.71 / 0.05)^2 \approx 4{,}480$ rolls. Halving the margin would quadruple it.
3. No. With $\alpha = 3$ the variance is finite, so the coverage rises (72.75%, 87.00% and 91.00% for $n = 5, 30, 200$, against 51.50%, 65.25% and 71.25% for $\alpha = 1.5$), but at $n = 200$ it is still 91%: the tails are still heavy, so the bell needs more data.
4. A mean far above the median and a few huge users mean a heavy right tail, so the range is probably too narrow and the mean is driven by a handful of users. Look at the distribution, check the coverage by simulating from the data, use the bootstrap (Module 07) or a log scale, and report the median and quantiles beside the mean.
5. $1{,}208 - 1{,}197 = 11$ lb, which is $11/1{,}197 \approx 0.9\%$ of the weight, not the published 9 lb and 0.8%.
6. No: each toss is independent, so tails is still 50%. The law of large numbers is about the **proportion**, which tends to 0.5. The **count** of heads minus tails does not settle; it typically grows like $\sqrt{n}$. A short run is not "evened out" later; it is outnumbered by later tosses.

</details>

### Independent Challenge

The rule "$n \geq 30$ is enough for the central limit theorem" is not a theorem. Choose a very skewed distribution (a lognormal with a spread of 1.5 has a skewness of about 33) and use simulation, with at least 1,000 samples for each $n$, to find the smallest $n$ at which "mean plus or minus 1.96 standard errors" contains the true mean about 95% of the time. Report the skewness, the table of coverage against $n$, and the $n$ you recommend. Then say what the table suggests about when to switch to the bootstrap.

<details><summary>Architectural Discussion</summary>

A reference simulation (NumPy and pandas):

```python
# Independent challenge: the smallest n at which mean +/- 1.96 standard errors covers the truth about 95% of the time,
# for a very skewed distribution (lognormal, sigma 1.5, true mean exp(1.125)).
import numpy as np
import pandas as pd

rng = np.random.default_rng(21)
sigma = 1.5
truth = np.exp(sigma ** 2 / 2)
skewness = (np.exp(sigma ** 2) + 2) * np.sqrt(np.exp(sigma ** 2) - 1)
print(f"lognormal sigma {sigma}: skewness {skewness:.1f}")
rows = []
for n in (30, 100, 300, 1_000, 3_000, 10_000, 30_000):
    samples = 1_500
    covered = 0
    for _ in range(samples):
        x = rng.lognormal(0.0, sigma, n)
        covered += abs(x.mean() - truth) <= 1.96 * x.std(ddof=1) / np.sqrt(n)
    rows.append({"n": n, "covers the truth": covered / samples})
print(pd.DataFrame(rows).round(3).to_string(index=False))
```

```text
lognormal sigma 1.5: skewness 33.5
    n  covers the truth
   30             0.774
  100             0.849
  300             0.886
 1000             0.924
 3000             0.931
10000             0.944
30000             0.949
```

- **The skewness is 33.5, and the coverage is 77% at $n = 30$, 92% at 1,000 and 94% at 10,000; it reaches about 95% only near $n = 30{,}000$.** The rule of 30 is off by three orders of magnitude for this variable.
- **The mean of a sample this skewed is driven by whichever extreme values happen to be in it.** A sample without any big value underestimates the mean *and* the standard error together, so the range is too narrow and misses the truth, which is why coverage is below 95% for so long.
- **When to switch:** if the skewness of one draw divided by $\sqrt{n}$ is not small, or the mean is far above the median, do not trust the normal range. Use the bootstrap, a transformation, or a statistic that does not depend on the tail (a median or a trimmed mean), and check the claim by simulation as above.
- **Your numbers will differ slightly** with another seed (each row is 1,500 samples, about half a point of noise), but the shape of the table should not.

</details>

---

## 7. Common Mistakes and Troubleshooting

- **Believing the law of large numbers evens out a streak.** It says the *average* of many draws approaches the mean; it says nothing about a short run being compensated. After ten heads, tails is not due.
- **Thinking the central limit theorem makes the data normal.** The data keep their shape; the *average* becomes bell-shaped. A skewed column stays skewed however many rows it has.
- **Using $n \geq 30$ as a law.** It works for mild data. Check the skewness and, better, simulate the coverage.
- **Averaging a heavy-tailed variable and reporting a standard error.** A mean far above the median, or a mean that jumps when a new extreme value arrives, means the standard error is not telling the truth.
- **Counting rows, not independent units.** Ten thousand events from 50 users are closer to 50 independent draws. Aggregate to the unit that was sampled before you average.
- **Confusing the standard deviation with the standard error.** The first describes how values differ; the second, $\sigma/\sqrt{n}$, describes how an average differs from sample to sample.
- **Expecting an average to remove a shared bias.** Averaging cancels random errors only. A crowd, a model ensemble or a set of sensors that all lean the same way gives an average that leans that way too.
- **Trusting a published number without checking it.** Even the arithmetic of a famous paper had a slip; recompute from the raw data when the result matters.

---

## 8. Operational Validation Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: Your A/B test on revenue per user is "significant" with a normal-based interval, but a handful of orders above $10,000 account for a third of the revenue. What do you do?</strong></summary>

The revenue is heavy-tailed, so the normal range may be too narrow and the mean is driven by a few users. Compare the result with and without those users, bootstrap the difference (Module 07), and report the median and quantiles of revenue, and the share of revenue from the top users, beside the mean.

</details>

<details><summary><strong>Checkpoint 2: A dashboard averages latency over 2 million requests and shows a tight error bar, but the 99th percentile is 40 times the median. Is the error bar the whole story?</strong></summary>

The error bar describes how well the mean is known, under independence and finite variance. A heavy tail means the mean can be dominated by rare slow requests, and the requests are probably not independent (shared servers, bursts). Report percentiles as well as the mean, and treat the error bar as a lower bound on the uncertainty.

</details>

<details><summary><strong>Checkpoint 3: You average the predictions of 100 models to reduce error. When will it help, and when will it not?</strong></summary>

It helps when the models' errors are partly independent, because they cancel in the average, as the guesses at the ox did. It helps little when the errors are shared (the same data, the same features, the same blind spot): the average then has the same bias as each model, which is why diverse models are better than many copies of one.

</details>

### Checkpoint Quiz

1. What does the law of large numbers say, and what does the central limit theorem add?
2. Why does the average of $n$ Cauchy draws not become more accurate as $n$ grows?
3. If you multiply the sample size by 100 (finite variance), what happens to the standard error?
4. Why was the 95% range for an exponential variable only 89% at $n = 30$ in the program?
5. In Galton's competition, why did the average of 787 separate guesses land on the true weight, and what could have stopped it?

<details><summary>Answers</summary>

1. The sample mean approaches the true mean as $n$ grows (independent draws, finite mean). The central limit theorem adds that the leftover error is roughly normal with spread $\sigma/\sqrt{n}$ (finite variance), which is what justifies a range of plus or minus 1.96 standard errors.
2. The Cauchy distribution has no mean, and the average of $n$ independent Cauchy draws has the same distribution as a single draw, so the spread stays about the same (an inter-quartile range near 2 in Workflow 3). Use the median instead.
3. It divides by 10, because it falls like $1/\sqrt{n}$ and $\sqrt{100} = 10$.
4. The exponential is skewed (skewness 2), so the mean of 30 still has a skewness of about 0.37 and lopsided tails (1.3% below, 3.3% above in Workflow 1), and a symmetric range misses more often than 5%.
5. Each guess was noisy but the errors pointed both ways, so they cancelled; the mean of the figures was 1,197 lb, the true weight. A shared bias (everyone guessing high because of a misleading label, or guessers copying each other) would not have cancelled.

</details>

---

## 9. Interview Practice

> [!interview]
> Explain the central limit theorem to someone who knows what a mean is, and say when it fails.

<details><summary>What a strong answer covers</summary>

- The mean of many independent draws from a distribution with a finite variance is approximately normal, with centre equal to the true mean and spread $\sigma/\sqrt{n}$, whatever the shape of the data.
- It is about the *mean*, not the data, and the approximation is better near the centre than in the tails.
- It fails or is slow for heavy-tailed data (Pareto with a small shape), is meaningless without a mean (Cauchy), and is misleading for dependent data, where the effective sample is smaller than $n$.
- How big is big enough depends on skewness, so "$n \geq 30$" is a rough guide for mild data only; simulate or use the bootstrap when it matters.

</details>

> [!interview]
> A colleague says "we have a million rows, so the mean is exact". What would you ask?

<details><summary>What a strong answer covers</summary>

- Are the rows independent, or is it a million events from a few thousand users?
- Is the variable heavy-tailed, so that a few values dominate the mean?
- Who is in the data (Module 00): a large biased sample gives a precise wrong number.
- Offer a check: the standard error with the correct unit of independence, the mean against the median, and a bootstrap interval.

</details>

---

> [!cheatsheet] LLN & Central Limit Theorem — Master Cheat Sheet
> ### 1. Core Theorems & Conditions
> - **Law of Large Numbers (LLN):** $\bar{X}_n \xrightarrow{p} \mu$ (requires independent draws and finite $\mathbb{E}[|X|] < \infty$).
> - **Central Limit Theorem (CLT):** $\frac{\bar{X}_n - \mu}{\sigma/\sqrt{n}} \xrightarrow{d} \mathcal{N}(0, 1)$ (requires independent draws and finite variance $\sigma^2 < \infty$).
> - **Skewness Decay:** Skewness of $\bar{X}_n$ is $\gamma_1 / \sqrt{n}$, where $\gamma_1$ is the population skewness.
>
> ### 2. Failure Modes & Fixes
> - **Cluster Correlation:** Intra-class correlation $\rho$ reduces $n$ to $n_{\text{eff}} \approx \frac{n}{1 + (m - 1)\rho}$ for clusters of size $m$.
> - **Heavy Tails (Cauchy / Pareto $\alpha \le 2$):** Sample mean does not settle or lacks normal limits; use median, trimmed mean, or log-transform.
>
> ### 3. Pre-Averaging Checklist
> - [ ] Verify the unit of independence (user vs. pageview/event)
> - [ ] Inspect skewness and extreme-value sensitivity (mean vs. median)
> - [ ] Test coverage via simulation or bootstrap before trusting $\pm 1.96\,SE$ on skewed data

---

### Try It Live (Browser Python)

Run this pure-Python simulation demonstrating CLT convergence for an Exponential(1) distribution vs. non-convergence of the sample mean (and stability of the median) for a Cauchy distribution:

```python
import math
import random
import statistics

random.seed(7)

def exp_draw():
    return -math.log(1.0 - random.random())

def cauchy_draw():
    return math.tan(math.pi * (random.random() - 0.5))

for n in (10, 100, 1000):
    exp_means = [sum(exp_draw() for _ in range(n)) / n for _ in range(500)]
    exp_sd = statistics.stdev(exp_means)
    # Check 95% z-interval coverage around true mean = 1.0
    covered = sum(
        1 for _ in range(500)
        if abs((sum(exp_draw() for _ in range(n)) / n) - 1.0) <= 1.96 * (1.0 / math.sqrt(n))
    ) / 500
    print(f"Exp(1) n={n:4d} | empirical SE={exp_sd:.4f} (theory={1/math.sqrt(n):.4f}) | 95% cov={covered:.3f}")

print("---")
for n in (10, 100, 1000):
    c_means = sorted(sum(cauchy_draw() for _ in range(n)) / n for _ in range(400))
    c_meds = sorted(statistics.median(cauchy_draw() for _ in range(n)) for _ in range(400))
    iqr_mean = c_means[300] - c_means[100]
    iqr_med = c_meds[300] - c_meds[100]
    print(f"Cauchy n={n:4d} | IQR(mean)={iqr_mean:.3f} | IQR(median)={iqr_med:.3f}")
```

---

## Interview questions

> [!interview]
> **What is the difference between the Law of Large Numbers and the Central Limit Theorem?**  
> LLN states that as $n \to \infty$, the sample mean $\bar{X}_n$ converges to the true population mean $\mu$ (requiring finite mean). CLT goes further: provided variance $\sigma^2$ is finite, the standardized error $\sqrt{n}(\bar{X}_n - \mu)/\sigma$ converges in distribution to $\mathcal{N}(0, 1)$, giving both the bell shape and the $1/\sqrt{n}$ rate needed for confidence intervals.

> [!interview]
> **Why does the "$n \ge 30$" rule fail on revenue-per-user or latency metrics, and how do you handle it?**  
> Revenue and latency are strongly right-skewed ($\gamma_1 \gg 0$). Because the skewness of $\bar{X}_n$ shrinks only as $\gamma_1/\sqrt{n}$, $n=30$ still leaves a lopsided sampling distribution where symmetric $\pm 1.96\,SE$ intervals under-cover. Fix it by using larger $n$, bootstrapping, or reporting medians/trimmed means.

> [!interview]
> **If you have 1,000,000 click events from 5,000 users, why is $\sigma/\sqrt{1{,}000{,}000}$ wrong?**  
> Events from the same user are positively correlated, so they are not 1,000,000 independent draws. The effective sample size is governed by the number of users (5,000) and intra-user correlation $\rho$, making the true standard error much larger. Aggregate to one metric per user (or use cluster-robust standard errors).

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question LLN & Central Limit Theorem Quiz](/practice/quiz/ml-stat-lln-and-clt/).

<details>
<summary><strong>1. Which condition is required for the Central Limit Theorem to hold that is NOT required for the Weak Law of Large Numbers?</strong></summary>

Finite variance ($\sigma^2 < \infty$). LLN only requires a finite mean ($\mathbb{E}[|X|] < \infty$).
</details>

<details>
<summary><strong>2. Why does averaging 1,000 independent Cauchy draws fail to reduce error compared to 1 draw?</strong></summary>

The Cauchy distribution has no finite mean or variance; the average of $n$ i.i.d. Cauchy variables has the exact same distribution as a single draw.
</details>

<details>
<summary><strong>3. How does the skewness of a sample mean $\bar{X}_n$ scale with sample size $n$?</strong></summary>

It scales as $\gamma_1 / \sqrt{n}$, where $\gamma_1$ is the skewness of the underlying distribution.
</details>

<details>
<summary><strong>4. If 100 clusters each contain $m = 10$ observations with intra-class correlation $\rho = 0.5$, what is the approximate effective sample size?</strong></summary>

$n_{\text{eff}} \approx \frac{1000}{1 + (10 - 1)(0.5)} = \frac{1000}{5.5} \approx 182$ instead of $1{,}000$.
</details>

<details>
<summary><strong>5. In Francis Galton's 1907 ox-weighing competition, why did the crowd's aggregate estimate land within 1% of the true weight?</strong></summary>

Individual guesses had independent random errors that cancelled when averaged/aggregated, whereas a shared bias (e.g., copying one bad estimate) would not have cancelled.
</details>

<details>
<summary><strong>6. For a heavy-tailed metric where the mean is unstable, which location estimator remains well-behaved?</strong></summary>

The sample median (or a trimmed mean), which converges even for distributions like the Cauchy that lack a mean.
</details>

## Summary

- **LLN vs. CLT:** LLN guarantees convergence of $\bar{X}_n$ to $\mu$ (finite mean); CLT guarantees $\mathcal{N}(\mu, \sigma^2/n)$ fluctuations (finite variance).
- **Skewness Slows Normalcy:** "$n \ge 30$" is only safe for mildly skewed data; heavy right skew requires larger $n$ or bootstrap intervals.
- **Tails and Independence Matter:** Infinite-variance/mean distributions break CLT/LLN, and correlated rows inflate variance via $n_{\text{eff}} < n$.
- **Practical Remedies:** Aggregate to the independent unit (e.g., user) and use medians or bootstrap when tails are extreme.

## Further Reading and Sources

- [Wallis, "Revisiting Francis Galton's Forecasting Competition", *Statistical Science* 29(3):420 to 424 (2014)](https://arxiv.org/abs/1410.3989) — the re-examination of the ox-weighing data: 787 entries, the corrected median and outcome, the quartiles, and the mean that coincides with the outcome.
- [Galton, "Vox Populi", *Nature* 75:450 to 451 (7 March 1907)](https://doi.org/10.1038/075450a0) — the original letter.
- [Wisdom of the crowd (Wikipedia)](https://en.wikipedia.org/wiki/Wisdom_of_the_crowd) — the ox experiment and the conditions under which a crowd is not wise: independence and shared bias.
- [Law of large numbers (Wikipedia)](https://en.wikipedia.org/wiki/Law_of_large_numbers) — the statement, the requirement of a finite mean, the Cauchy counterexample and the point that a small number of observations need not match the expected value.
- [Central limit theorem (Wikipedia)](https://en.wikipedia.org/wiki/Central_limit_theorem) — the classical statement, the role of the third moment in the speed of convergence, and limits that are not normal when the variance is infinite.
- [Cauchy distribution (Wikipedia)](https://en.wikipedia.org/wiki/Cauchy_distribution) — no mean or variance, the sample mean having the distribution of a single draw, and the median as an estimator.

## Next

Continue to **[Module 02: Estimation: Bias, Variance and Maximum Likelihood](../02-estimation-bias-variance-and-maximum-likelihood/README.md)**, which asks how to turn a sample into the best single guess of a parameter, and what "best" can mean.
