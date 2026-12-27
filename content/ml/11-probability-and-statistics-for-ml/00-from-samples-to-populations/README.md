# Module 00: From Samples to Populations: What a Sample Can and Cannot Tell You

<!-- hero: hld -->
**Track 11: Probability & Statistics for ML · Lesson 1 of 9** · Prerequisites: [Module 06: Probability Distributions and Bayes' Theorem](../../02-math-for-machine-learning/06-probability-distributions-and-bayes-theorem/README.md) and [Module 02: Train, Validation and Test Splits, and Data Leakage](../../01-ml-foundations-and-evaluation/02-train-validation-test-splits-and-data-leakage/README.md)

> [!sixty]
> 1. **Selection beats sample size.** A biased sample of 10 million rows gives a precise answer to the wrong question; bias never shrinks as $n$ grows.
> 2. **Noise shrinks at $1/\sqrt{n}$.** The standard error $SE(\hat{p}) = \sqrt{p(1-p)/n}$ halves only when you quadruple the sample size.
> 3. **Four failure points break representativeness.** Coverage gaps, self-selection, non-response, and survivorship/selective labels each push estimates systematically off truth.
> 4. **Post-stratification only fixes what you reached.** Reweighting repairs imbalances among observed groups, but cannot reconstruct a group with zero representation.
> 5. **Random exploration defeats selective labels.** Keeping a small random holdout whose outcome is always observed is the only unbiased way to evaluate gating models.

> **Prerequisites:** [Module 06: Probability Distributions and Bayes' Theorem](../../02-math-for-machine-learning/06-probability-distributions-and-bayes-theorem/README.md) and [Module 02: Train, Validation and Test Splits, and Data Leakage](../../01-ml-foundations-and-evaluation/02-train-validation-test-splits-and-data-leakage/README.md).  
> **Estimated Reading Time:** 40 minutes  
> **Target Audience:** Learners who will report numbers from data (a conversion rate, an accuracy, an average) and need to know when the number can be trusted, and how far

> [!TIP]
> **The Golden Rule of Sampling:** **How the sample was chosen matters more than how big it is.** More data shrinks the noise in an estimate, but it never removes a bias: a biased sample of ten million gives a precise answer to the wrong question. Before you ask "how many rows?", ask "who could be in this data, and who answered?".

## Roadmap

Every metric you report in ML or product analytics—a conversion rate, a test-set accuracy, an average order value—is an inference from a subset of rows to a broader population. Without separating sampling noise from structural bias, large datasets create false confidence.

After this lecture you will be able to:
- Distinguish sampling error (noise) from selection, coverage, non-response, and survivorship bias.
- Compute standard errors and worst-case sample sizes for proportions and means.
- Diagnose why large biased polls (such as the 1936 *Literary Digest* poll) fail while smaller random samples succeed.
- Apply post-stratification weights and random exploration holdouts to mitigate recoverable bias.

> [!key]
> Sample size controls variance ($O(1/\sqrt{n})$), whereas sampling design controls bias; no amount of additional data from a biased collection mechanism can remove systematic error.

<!-- play: ml-ab-power-lab -->

---

## Why This Matters

Almost every number a data scientist reports comes from a sample: the users who were logged in this week, the customers who answered a survey, the rows that happened to be labelled, the test set. The work of statistics starts with one honest question: **what group do these rows speak for?**

Two things can be wrong with an estimate, and they behave in opposite ways. **Noise** (sampling error) is the luck of which rows you got; it shrinks as the sample grows, and the **standard error** measures it. **Bias** is a systematic gap between who you measured and who you meant; it does not shrink at all. A team that only looks at the size of its dataset is protected against the first and blind to the second, and the second is the one that ends careers: a model validated on the customers who stayed, an A/B test read from the users who clicked, a survey of the people who answered.

This module separates the two, gives you the formula for the noise, and uses a famous failed poll, a simulation you can run in four languages, and three short pandas workflows to show what each kind of error looks like and what can and cannot be repaired afterwards. The next modules (the central limit theorem, confidence intervals, hypothesis tests) all assume the sample was drawn fairly; this one teaches you to check that first.

---

## 1. Architectural Mental Model: Population, Frame, Sample, Estimate

> [!model]
> Think of sampling as **casting a net into a lake**: the *population* is every fish in the lake, the *sampling frame* is the depth where your net can reach, and *non-response* is the fish that slip through the mesh. Making the net bigger (more rows) only reduces luck-of-the-draw noise; it never catches fish swimming outside the net's reach.

**Step 1: Reaching the Data**

```mermaid
flowchart TD
    P["Population<br/>everyone you mean"] --> F["Sampling frame<br/>the list you can reach"]
    F --> S["Sample<br/>who is picked"]
```

**Step 2: Measuring and Comparing to Truth**

```mermaid
flowchart TD
    R["Respondents<br/>who answers"] --> E["Estimate<br/>a number from the rows"]
    E --> T["Truth<br/>population parameter"]
```

Each arrow is a place where the data can stop matching the group you care about. A **sampling frame** that leaves people out (coverage), a way of **picking** that favours some people (selection), and people who are picked but **do not answer** (non-response) all push the estimate away from the truth in one direction. None of them is fixed by collecting more rows from the same process.

| Term | Meaning | In a data science project |
| :--- | :--- | :--- |
| **Population** | Everyone or everything you want a statement about | All customers next quarter, not only those in the database today |
| **Parameter** | A number that describes the population: a true share, a true mean | The real conversion rate, which you never see |
| **Sampling frame** | The list you actually draw from | The rows in the table, the users in the logs |
| **Sample** | The units you picked from the frame | The training rows, the survey respondents, the labelled examples |
| **Estimate (statistic)** | A number computed from the sample, used to guess the parameter | The accuracy on the test set, the mean of a column |
| **Sampling error (noise)** | How much an estimate would change if you drew another sample of the same kind | Why two random test sets give slightly different accuracies |
| **Bias** | A systematic difference between the estimate and the parameter that remains however large the sample | Measuring only the customers who stayed |

### The Size of the Noise

If each person in a **random** sample supports something with probability $p$, the estimate of the share is $\hat{p}$, and its **standard error** is:

$$SE(\hat{p}) = \sqrt{\frac{p\,(1-p)}{n}}$$

For the mean of a numeric column the standard error is $s/\sqrt{n}$, where $s$ is the sample standard deviation. Two consequences are worth remembering:

1. **Quadruple the sample to halve the noise.** The error falls with $\sqrt{n}$, so going from 1,000 to 4,000 rows halves it, and going from 10,000 to 10,000,000 rows (a thousand times more) only shrinks it by about 32 times.
2. **The noise estimate is only valid for a random sample.** The formula says nothing about bias, and it grows more confident as $n$ grows, so a biased sample gets a *narrower*, wrong interval.

A rough **95% range** for the truth is the estimate plus or minus $1.96\,SE$. It works when the sample is random, large enough, and $p$ is not very near 0 or 1; Module 03 builds it properly and says what the 95% means. When a random sample is a large share of a finite population (say more than a tenth), the noise is a little smaller than the formula says, by the factor $\sqrt{(N-n)/(N-1)}$.

---

## 2. Systematic Reference and Comparison Grids

### Noise Against Bias

| | Noise (sampling error) | Bias |
| :--- | :--- | :--- |
| Cause | Luck of the draw | The way people got into the data |
| Direction | Random: sometimes high, sometimes low | One way, always |
| More rows | Shrinks, like $1/\sqrt{n}$ | Does not shrink |
| Measured by | The standard error | Nothing in the sample itself: you must know the process |
| Fixed by | A larger sample | A better frame, a random draw, following up non-responders, or a design that records who was missed |

### Ways a Sample Goes Wrong

> [!pitfall]
> **Big-Data Hubris:** Treating a 10-million-row log table as "the population" and reporting a razor-thin standard error ($\pm 0.01\%$) when the logging script silently dropped mobile Safari or ad-blocker traffic. The narrower interval only makes the biased number look more authoritative.

| Kind | What happens | Example in data science | What to do |
| :--- | :--- | :--- | :--- |
| **Coverage** | The frame leaves part of the population out | Training on web users when the product also serves phone-only users | Name who is missing; collect some of them, even a small random set |
| **Self-selection** | People choose to be in the data | Product reviews, opt-in surveys, bug reports | Do not read the share as the population's; compare with a random group |
| **Non-response** | People are picked but do not answer, and answerers differ | A satisfaction survey answered by the very happy and the very angry | Record response rates by group; follow up; weight if rates are known |
| **Survivorship** | Only the cases that survived are visible | Analysing the customers who stayed to learn why customers leave | Include the ones who left; define the population before the filter |
| **Selective labels** | The outcome is seen only for some cases | Repayment is known only for the loans that were approved | Keep a small random exploration group whose outcome is always recorded |
| **Measurement** | The value recorded is wrong in a systematic way | A sensor that drifts, a form that defaults to the first option | Check against a second source; look for sentinels and defaults |

### Sample Size for a Chosen Margin of Error

For a share, the worst case is $p = 0.5$, which gives the largest standard error. For a 95% margin of error $m$ (in the same units as $p$):

$$n \approx \frac{1.96^2 \times 0.25}{m^2} = \frac{0.9604}{m^2}$$

| Margin of error | Sample size (worst case) |
| :--- | :--- |
| plus or minus 5 points ($m = 0.05$) | 385 |
| plus or minus 3 points ($m = 0.03$) | 1,068 |
| plus or minus 2 points ($m = 0.02$) | 2,401 |
| plus or minus 1 point ($m = 0.01$) | 9,604 |

These sizes only buy the noise. They say nothing about the frame.

---

## 3. Real Case Study: The 1936 *Literary Digest* Poll

In 1936 the magazine *The Literary Digest* ran a straw poll of the US presidential election between Franklin D. Roosevelt and Alf Landon. It had correctly predicted the winner of the previous five elections, and it was a very large poll. It was also badly wrong. The facts below come from the Wikipedia articles on the magazine and the election, and from Peverill Squire, "Why the 1936 Literary Digest Poll Failed", *Public Opinion Quarterly* 52(1):125 to 133 (1988), which examined why.

| What | Detail |
| :--- | :--- |
| The size of the poll | About 10 million questionnaires were mailed and 2.38 million came back, a response of about 24% |
| Where the names came from | The magazine's own readers, then lists of registered automobile owners and of telephone users |
| What the Digest predicted | A Landon win, with 57.08% of the popular vote and 370 electoral votes |
| What happened | Roosevelt took the popular vote with 60.8% (27,752,648 votes) against Landon's 36.5% (16,681,862), and won every state except Maine and Vermont |
| The rival | George Gallup's poll used a much smaller sample, about 50,000, and predicted a Roosevelt win; his final poll gave Roosevelt 55.7% |
| What Squire found | Using a 1937 Gallup survey that asked people whether they had taken part in the Digest poll, he concluded that the Digest's **sample** and its **response** were both biased, and that together they produced a badly wrong estimate; had everyone polled responded, the Digest would at least have predicted that Roosevelt would win |

**Step 1: Literary Digest — Coverage Bias in the Frame**

```mermaid
flowchart TD
    A["About 10 million addressed<br/>readers, car & phone lists"] --> B["Coverage bias<br/>richer households over-represented"]
    B --> C["2.38 million replies<br/>about 24%"]
```

**Step 2: Literary Digest vs. Gallup — Non-Response and Outcome**

```mermaid
flowchart TD
    subgraph Digest["Literary Digest"]
        direction TD
        C2["2.38 million replies"] --> D["Non-response bias<br/>answerers differ from<br/>non-answerers"]
        D --> E["Predicted:<br/>Landon 57.08%"]
    end
    subgraph Gallup["George Gallup"]
        direction TD
        G["About 50,000 people<br/>chosen by quotas"] --> H["Predicted:<br/>Roosevelt ahead"]
    end
```

### What to Take From It

1. **A huge sample did not help.** 2.38 million replies, nearly fifty times Gallup's whole sample, gave the wrong winner. A standard error computed from that many answers is tiny, so an interval around the Digest's figure would have been very narrow and very wrong. Precision about the wrong group is the most dangerous number a data team can produce.
2. **There were two separate failures, and they point in different directions.** The frame (who got a questionnaire) was skewed, and who answered was skewed again. Fixing only one would not have been enough in general; Squire's finding that a full response would have got the winner right shows how large the second one was.
3. **The same failure appears in every data project.** Replace "readers and telephone users" with "users who logged in", "labelled examples", "customers in the CRM" or "people who clicked", and the story is a model trained on a group that is not the group it will serve.

---

## 4. The Same Experiment, in Four Languages (`carousel`)

The program does **not** use real poll data. It simulates a population of 200,000 people in which 30% are "on a mailing list" and support A with probability 62%, while the other 70% support A with probability 25% (so the true support is about 36%, the same shape as the case study; the numbers are invented for the simulation). It then estimates the support two ways, with samples of 100, 1,000, 10,000 and 100,000: a **simple random sample** of everyone, and a sample drawn **only from the people on the list**. For each it prints the estimate, the standard error $\sqrt{\hat{p}(1-\hat{p})/n}$, the 95% range and whether it covers the truth. Finally it draws 200 random samples of 1,000 and compares the spread of their estimates with the formula. A small fixed random generator (the state times 48271, modulo $2^{31}-1$) is written out in every language, so all four draw the same numbers and print the same text. Samples are drawn with replacement (every draw is independent), so the standard error formula holds exactly, even for 100,000 draws from 200,000 people.

````carousel
```python
"""A sample can only speak for the people it was drawn from.

A simulated population of 200,000 people. 30% are on a "mailing list" and 62% of them support A;
the other 70% are not on the list and 25% of them support A. We estimate the support for A two ways:
a simple random sample of everyone, and a sample of the list only (the people who are easy to reach).
The numbers echo the shape of the 1936 Literary Digest poll; they are a simulation, not its data.
"""
import math

N = 200_000
MODULUS = 2_147_483_647
state = 12345


def draw():
    """The next number of a small, fixed random generator (the same one in every language)."""
    global state
    state = state * 48271 % MODULUS
    return state


# 1. the population: listed (30%) support A with chance 62%, the rest (70%) with chance 25%
listed = []
supports = []
for _ in range(N):
    on_list = draw() % 1000 < 300
    chance = 620 if on_list else 250
    listed.append(on_list)
    supports.append(draw() % 1000 < chance)
listed_ids = [i for i in range(N) if listed[i]]
truth = sum(supports) / N
print(f"population: {N} people, {len(listed_ids)} on the list; true support for A: {truth * 100:.2f}%")


def report(label, ids):
    n = len(ids)
    p = sum(supports[i] for i in ids) / n
    se = math.sqrt(p * (1 - p) / n)
    low, high = p - 1.96 * se, p + 1.96 * se
    covers = "yes" if low <= truth <= high else "NO"
    print(f"  {label} n = {n:6d}: estimate {p * 100:5.2f}%, standard error {se * 100:4.2f}%, "
          f"95% interval {low * 100:5.2f}% to {high * 100:5.2f}%, covers the truth: {covers}")
    return p


print("everyone has the same chance of being picked:")
for n in (100, 1_000, 10_000, 100_000):
    report("random", [draw() % N for _ in range(n)])
print("only the people on the list can be picked:")
for n in (100, 1_000, 10_000, 100_000):
    report("listed", [listed_ids[draw() % len(listed_ids)] for _ in range(n)])

# 2. what "standard error" means: draw the same size of sample again and again
estimates = []
for _ in range(200):
    ids = [draw() % N for _ in range(1_000)]
    estimates.append(sum(supports[i] for i in ids) / 1_000)
mean = sum(estimates) / len(estimates)
spread = math.sqrt(sum((e - mean) ** 2 for e in estimates) / (len(estimates) - 1))
formula = math.sqrt(truth * (1 - truth) / 1_000)
print(f"200 random samples of 1000: the estimates spread by {spread * 100:.2f}% (formula: {formula * 100:.2f}%)")
```

<!-- slide -->

```typescript
// A sample can only speak for the people it was drawn from (the same program as the Python tab).
// A simulated population of 200,000 people: 30% are on a "mailing list" and 62% of them support A;
// the other 70% are not on the list and 25% of them support A. The numbers echo the shape of the
// 1936 Literary Digest poll; they are a simulation, not its data.
const N = 200_000;
const MODULUS = 2_147_483_647;
let state = 12345;

// The next number of a small, fixed random generator (the same one in every language).
function draw(): number {
  state = (state * 48271) % MODULUS;
  return state;
}

// 1. the population: listed (30%) support A with chance 62%, the rest (70%) with chance 25%
const listed: boolean[] = [];
const supports: boolean[] = [];
for (let i = 0; i < N; i++) {
  const onList = draw() % 1000 < 300;
  const chance = onList ? 620 : 250;
  listed.push(onList);
  supports.push(draw() % 1000 < chance);
}
const listedIds: number[] = [];
for (let i = 0; i < N; i++) if (listed[i]) listedIds.push(i);
const share = (ids: number[]): number => ids.filter((i) => supports[i]).length / ids.length;
const truth = share(Array.from({ length: N }, (_, i) => i));
console.log(`population: ${N} people, ${listedIds.length} on the list; true support for A: ${(truth * 100).toFixed(2)}%`);

function report(label: string, ids: number[]): void {
  const n = ids.length;
  const p = share(ids);
  const se = Math.sqrt((p * (1 - p)) / n);
  const low = p - 1.96 * se;
  const high = p + 1.96 * se;
  const covers = low <= truth && truth <= high ? "yes" : "NO";
  console.log(`  ${label} n = ${String(n).padStart(6)}: estimate ${(p * 100).toFixed(2).padStart(5)}%, ` +
    `standard error ${(se * 100).toFixed(2)}%, 95% interval ${(low * 100).toFixed(2).padStart(5)}% to ` +
    `${(high * 100).toFixed(2).padStart(5)}%, covers the truth: ${covers}`);
}

const sizes = [100, 1_000, 10_000, 100_000];
console.log("everyone has the same chance of being picked:");
for (const n of sizes) report("random", Array.from({ length: n }, () => draw() % N));
console.log("only the people on the list can be picked:");
for (const n of sizes) report("listed", Array.from({ length: n }, () => listedIds[draw() % listedIds.length]));

// 2. what "standard error" means: draw the same size of sample again and again
const estimates: number[] = [];
for (let r = 0; r < 200; r++) estimates.push(share(Array.from({ length: 1_000 }, () => draw() % N)));
const mean = estimates.reduce((a, b) => a + b, 0) / estimates.length;
const spread = Math.sqrt(estimates.reduce((a, e) => a + (e - mean) ** 2, 0) / (estimates.length - 1));
const formula = Math.sqrt((truth * (1 - truth)) / 1_000);
console.log(`200 random samples of 1000: the estimates spread by ${(spread * 100).toFixed(2)}% ` +
  `(formula: ${(formula * 100).toFixed(2)}%)`);
```

<!-- slide -->

```go
// A sample can only speak for the people it was drawn from (the same program as the Python tab).
// A simulated population of 200,000 people: 30% are on a "mailing list" and 62% of them support A;
// the other 70% are not on the list and 25% of them support A. The numbers echo the shape of the
// 1936 Literary Digest poll; they are a simulation, not its data.
package main

import (
	"fmt"
	"math"
)

const n = 200000
const modulus int64 = 2147483647

var state int64 = 12345

// draw returns the next number of a small, fixed random generator (the same one in every language).
func draw() int64 {
	state = state * 48271 % modulus
	return state
}

var supports [n]bool

func share(ids []int) float64 {
	count := 0
	for _, i := range ids {
		if supports[i] {
			count++
		}
	}
	return float64(count) / float64(len(ids))
}

func report(label string, ids []int, truth float64) {
	size := len(ids)
	p := share(ids)
	se := math.Sqrt(p * (1 - p) / float64(size))
	low, high := p-1.96*se, p+1.96*se
	covers := "NO"
	if low <= truth && truth <= high {
		covers = "yes"
	}
	fmt.Printf("  %s n = %6d: estimate %5.2f%%, standard error %4.2f%%, 95%% interval %5.2f%% to %5.2f%%, covers the truth: %s\n",
		label, size, p*100, se*100, low*100, high*100, covers)
}

func main() {
	// 1. the population: listed (30%) support A with chance 62%, the rest (70%) with chance 25%
	var listedIDs, everyone []int
	for i := 0; i < n; i++ {
		onList := draw()%1000 < 300
		chance := int64(250)
		if onList {
			chance = 620
			listedIDs = append(listedIDs, i)
		}
		supports[i] = draw()%1000 < chance
		everyone = append(everyone, i)
	}
	truth := share(everyone)
	fmt.Printf("population: %d people, %d on the list; true support for A: %.2f%%\n", n, len(listedIDs), truth*100)

	sizes := []int{100, 1000, 10000, 100000}
	fmt.Println("everyone has the same chance of being picked:")
	for _, size := range sizes {
		ids := make([]int, size)
		for k := range ids {
			ids[k] = int(draw() % n)
		}
		report("random", ids, truth)
	}
	fmt.Println("only the people on the list can be picked:")
	for _, size := range sizes {
		ids := make([]int, size)
		for k := range ids {
			ids[k] = listedIDs[int(draw()%int64(len(listedIDs)))]
		}
		report("listed", ids, truth)
	}

	// 2. what "standard error" means: draw the same size of sample again and again
	estimates := make([]float64, 200)
	for r := range estimates {
		ids := make([]int, 1000)
		for k := range ids {
			ids[k] = int(draw() % n)
		}
		estimates[r] = share(ids)
	}
	mean := 0.0
	for _, e := range estimates {
		mean += e
	}
	mean /= float64(len(estimates))
	sum := 0.0
	for _, e := range estimates {
		sum += (e - mean) * (e - mean)
	}
	spread := math.Sqrt(sum / float64(len(estimates)-1))
	formula := math.Sqrt(truth * (1 - truth) / 1000)
	fmt.Printf("200 random samples of 1000: the estimates spread by %.2f%% (formula: %.2f%%)\n", spread*100, formula*100)
}
```

<!-- slide -->

```csharp
// A sample can only speak for the people it was drawn from (the same program as the Python tab).
// A simulated population of 200,000 people: 30% are on a "mailing list" and 62% of them support A;
// the other 70% are not on the list and 25% of them support A. The numbers echo the shape of the
// 1936 Literary Digest poll; they are a simulation, not its data.
using System;
using System.Collections.Generic;
using System.Linq;

const int N = 200_000;
const long Modulus = 2_147_483_647;
long state = 12345;

// The next number of a small, fixed random generator (the same one in every language).
long Draw()
{
    state = state * 48271 % Modulus;
    return state;
}

// 1. the population: listed (30%) support A with chance 62%, the rest (70%) with chance 25%
var supports = new bool[N];
var listedIds = new List<int>();
for (int i = 0; i < N; i++)
{
    bool onList = Draw() % 1000 < 300;
    long chance = onList ? 620 : 250;
    if (onList) listedIds.Add(i);
    supports[i] = Draw() % 1000 < chance;
}

double Share(IReadOnlyList<int> ids) => (double)ids.Count(i => supports[i]) / ids.Count;

double truth = Share(Enumerable.Range(0, N).ToList());
Console.WriteLine($"population: {N} people, {listedIds.Count} on the list; true support for A: {truth * 100:F2}%");

void Report(string label, List<int> ids)
{
    int n = ids.Count;
    double p = Share(ids);
    double se = Math.Sqrt(p * (1 - p) / n);
    double low = p - 1.96 * se, high = p + 1.96 * se;
    string covers = low <= truth && truth <= high ? "yes" : "NO";
    Console.WriteLine($"  {label} n = {n,6}: estimate {p * 100,5:F2}%, standard error {se * 100:F2}%, " +
        $"95% interval {low * 100,5:F2}% to {high * 100,5:F2}%, covers the truth: {covers}");
}

int[] sizes = { 100, 1_000, 10_000, 100_000 };
Console.WriteLine("everyone has the same chance of being picked:");
foreach (int size in sizes)
{
    var ids = new List<int>();
    for (int k = 0; k < size; k++) ids.Add((int)(Draw() % N));
    Report("random", ids);
}
Console.WriteLine("only the people on the list can be picked:");
foreach (int size in sizes)
{
    var ids = new List<int>();
    for (int k = 0; k < size; k++) ids.Add(listedIds[(int)(Draw() % listedIds.Count)]);
    Report("listed", ids);
}

// 2. what "standard error" means: draw the same size of sample again and again
var estimates = new List<double>();
for (int r = 0; r < 200; r++)
{
    var ids = new List<int>();
    for (int k = 0; k < 1_000; k++) ids.Add((int)(Draw() % N));
    estimates.Add(Share(ids));
}
double mean = estimates.Sum() / estimates.Count;
double spread = Math.Sqrt(estimates.Sum(e => (e - mean) * (e - mean)) / (estimates.Count - 1));
double formula = Math.Sqrt(truth * (1 - truth) / 1_000);
Console.WriteLine($"200 random samples of 1000: the estimates spread by {spread * 100:F2}% (formula: {formula * 100:F2}%)");
```
````

**Observed output (identical in Python 3.13.14, Node 24, Go 1.22 and .NET 10):**

```text
population: 200000 people, 60144 on the list; true support for A: 36.12%
everyone has the same chance of being picked:
  random n =    100: estimate 45.00%, standard error 4.97%, 95% interval 35.25% to 54.75%, covers the truth: yes
  random n =   1000: estimate 34.60%, standard error 1.50%, 95% interval 31.65% to 37.55%, covers the truth: yes
  random n =  10000: estimate 35.79%, standard error 0.48%, 95% interval 34.85% to 36.73%, covers the truth: yes
  random n = 100000: estimate 35.75%, standard error 0.15%, 95% interval 35.46% to 36.05%, covers the truth: NO
only the people on the list can be picked:
  listed n =    100: estimate 63.00%, standard error 4.83%, 95% interval 53.54% to 72.46%, covers the truth: NO
  listed n =   1000: estimate 62.80%, standard error 1.53%, 95% interval 59.80% to 65.80%, covers the truth: NO
  listed n =  10000: estimate 61.90%, standard error 0.49%, 95% interval 60.95% to 62.85%, covers the truth: NO
  listed n = 100000: estimate 61.71%, standard error 0.15%, 95% interval 61.41% to 62.01%, covers the truth: NO
200 random samples of 1000: the estimates spread by 1.64% (formula: 1.52%)
```

What to notice:

- **The random samples behave like the formula.** The estimates are 45.00%, 34.60%, 35.79% and 35.75% against a truth of 36.12%, and the standard error falls from 4.97% to 1.50%, 0.48% and 0.15%: each tenfold increase in $n$ divides it by about $\sqrt{10} \approx 3.2$.
- **One range misses, and that is expected.** At $n = 100{,}000$ the 95% range is 35.46% to 36.05% and the truth is 36.12%, outside by 0.07 points. A 95% range misses about one time in twenty; exercise 4 counts it.
- **The list-only samples are confidently wrong.** The estimates stay at 63.00%, 62.80%, 61.90% and 61.71%, near the list's own 62%, while the standard error shrinks to 0.15%. At $n = 100{,}000$ the range is 61.41% to 62.01%: narrow, and 25 points away from the truth. Ten thousand times more people made the answer *more certain*, not more right.
- **The standard error is the spread of repeated estimates.** The 200 random samples of 1,000 gave estimates that spread by 1.64% against the formula's 1.52%. Two hundred samples is not many, so the observed spread is itself only good to a few percent; Workflow 2 uses more.

---

## 5. Practical Hands-On Verification Workflows (Python 3.13, NumPy 2.5.5, pandas 3.1.2)

Each workflow is a separate script that starts from the same setup, so the numbers shown are the numbers you get.

### Setup: The Same Population in pandas

```python
"""The simulated population of the lesson: 200,000 people. 30% are on a mailing list and 62% of them support A;
the other 70% are not on the list and 25% of them support A. (A simulation, not data from any real poll.)"""
import numpy as np
import pandas as pd

N = 200_000
MODULUS = 2_147_483_647


def population():
    """The same people as the four-language program: the same generator, in the same order."""
    state = 12345
    listed, supports = [], []
    for _ in range(N):
        state = state * 48271 % MODULUS
        on_list = state % 1000 < 300
        state = state * 48271 % MODULUS
        listed.append(on_list)
        supports.append(state % 1000 < (620 if on_list else 250))
    return pd.DataFrame({"on_list": listed, "supports_a": supports})


people = population()
truth = people["supports_a"].mean()
print(f"{len(people)} people; true support for A: {truth:.2%}")
```

```text
200000 people; true support for A: 36.12%
```

### Workflow 1: Weights Repair Imbalance Inside the Groups You Reached, Not Missing Groups

```python
# Workflow 1: a sample that over-represents the people who are easy to reach, and what weights can and cannot fix.
listed = people[people["on_list"]].sample(3_500, random_state=1)
others = people[~people["on_list"]].sample(1_500, random_state=1)
sample = pd.concat([listed, others])  # 70% listed, 30% not: the population is 30% and 70%
print(f"unweighted estimate from {len(sample)} people: {sample['supports_a'].mean():.2%}")

by_group = sample.groupby("on_list")["supports_a"].agg(rows="size", support="mean")
by_group["sample_share"] = by_group["rows"] / len(sample)
by_group["population_share"] = people["on_list"].value_counts(normalize=True).sort_index()
by_group["weight"] = by_group["population_share"] / by_group["sample_share"]
print(by_group.round(4).to_string())
weighted = (by_group["support"] * by_group["population_share"]).sum()
print(f"weighted estimate (each group counted at its population share): {weighted:.2%}")

# a sample with nobody from the second group: there is nothing to weight
only_listed = people[people["on_list"]].sample(5_000, random_state=2)
print(f"people reached from the second group: {(~only_listed['on_list']).sum()}")
print(f"listed-only estimate: {only_listed['supports_a'].mean():.2%} (weights cannot add people you never reached)")
```

**Observed Output:**

```text
200000 people; true support for A: 36.12%
unweighted estimate from 5000 people: 51.88%
         rows  support  sample_share  population_share  weight
on_list                                                       
False    1500    0.250           0.3            0.6993  2.3309
True     3500    0.634           0.7            0.3007  0.4296
weighted estimate (each group counted at its population share): 36.55%
people reached from the second group: 0
listed-only estimate: 62.16% (weights cannot add people you never reached)
```

- **The unweighted estimate is 51.88%** because 70% of the sample is on the list, while only 30% of the population is.
- **A weight is the population share divided by the sample share.** Listed people get 0.43 and the others 2.33, which is the same as counting each group at its share of the population. The weighted estimate is 36.55%, within half a point of the truth, from the same rows. (This is called post-stratification.)
- **When a group is absent, there is nothing to weight.** The listed-only sample reached none of the second group, and its estimate stays at 62.16%. Weighting repairs the *mix of the people you reached*; it cannot create people you never reached.

### Workflow 2: The Standard Error Falls Like One Over the Square Root of n

```python
# Workflow 2: the standard error against the sample size, from the formula and from repeated samples.
rng = np.random.default_rng(7)
supports = people["supports_a"].to_numpy()
p = supports.mean()
print(f"{'n':>7} {'formula SE':>11} {'observed spread':>16} {'observed x sqrt(n)':>19}")
for n in (100, 400, 1_600, 6_400, 25_600):
    estimates = [supports[rng.integers(0, N, n)].mean() for _ in range(400)]  # 400 samples of size n
    spread = float(np.std(estimates, ddof=1))
    formula = (p * (1 - p) / n) ** 0.5
    print(f"{n:>7} {formula:>10.2%} {spread:>16.2%} {spread * n ** 0.5:>19.3f}")
print(f"sqrt(p (1 - p)) = {(p * (1 - p)) ** 0.5:.3f}")
```

**Observed Output:**

```text
200000 people; true support for A: 36.12%
      n  formula SE  observed spread  observed x sqrt(n)
    100      4.80%            4.81%               0.481
    400      2.40%            2.44%               0.487
   1600      1.20%            1.19%               0.477
   6400      0.60%            0.60%               0.482
  25600      0.30%            0.30%               0.476
sqrt(p (1 - p)) = 0.480
```

- **The formula and the repeated samples agree**: for each $n$ the spread of 400 estimates is within about 2% of the formula's value.
- **Multiplying the observed spread by $\sqrt{n}$ gives the same number every time**, about 0.48, which is $\sqrt{p(1-p)}$ for $p = 36.12\%$. That constant is what "the error falls like $1/\sqrt{n}$" means: each fourfold increase in $n$ halves the spread (4.81%, 2.44%, 1.19%, 0.60%, 0.30%).

### Workflow 3: Non-Response, and Weighting by the Response Rate

```python
# Workflow 3: non-response. Everyone in the sample is asked, but the people on the list answer far more often.
rng = np.random.default_rng(7)
sample = people.sample(20_000, random_state=3).copy()
sample["answers"] = rng.random(len(sample)) < np.where(sample["on_list"], 0.60, 0.20)
answered = sample[sample["answers"]]
print(f"asked {len(sample)}, answered {len(answered)} ({len(answered) / len(sample):.1%})")
print(f"estimate from everyone asked (as if all had answered): {sample['supports_a'].mean():.2%}")
print(f"estimate from the people who answered:                 {answered['supports_a'].mean():.2%}")

rates = sample.groupby("on_list")["answers"].mean()  # the response rate of each group
print("response rate by group:", {bool(k): round(float(v), 3) for k, v in rates.items()})
weights = answered["on_list"].map(1 / rates)  # an answer from a group that rarely answers counts for more
corrected = (answered["supports_a"] * weights).sum() / weights.sum()
print(f"estimate with each answer weighted by 1 / its group's response rate: {corrected:.2%}")
```

**Observed Output:**

```text
200000 people; true support for A: 36.12%
asked 20000, answered 6346 (31.7%)
estimate from everyone asked (as if all had answered): 36.02%
estimate from the people who answered:                 45.29%
response rate by group: {False: 0.199, True: 0.591}
estimate with each answer weighted by 1 / its group's response rate: 35.22%
```

- **Everyone in the sample was asked, and the sample was random**, so asking all of them would have given 36.02%, close to the truth.
- **Only 31.7% answered, and the people on the list answered three times as often** (59.1% against 19.9%). The answerers say 45.29%: nine points too high, from non-response alone.
- **Weighting each answer by one over its group's response rate** gives 35.22%. It works here because the response rate of each group is known from the sample. In the real world you must find the rates (a follow-up with a random subset of non-responders is the standard way), and the repair assumes that within a group the answerers resemble the non-answerers. That assumption is a risk you state, not a fact.

---

## 6. Hands-On Exercises and Independent Challenge

### Practical Exercises

1. **Size a poll.** How many people does a poll need for a 95% margin of error of plus or minus 2 points in the worst case? What does it need for plus or minus 1 point?
2. **Remove the bias in the program.** In the four-language program change `< 300` (the share on the list) to `< 1000`, so that everyone is on the list. Run it. What do the "random" and "listed" blocks now show, and why?
3. **Predict, then check.** From the Python output, what should the standard error of a random sample of 4,000 be? Verify with the formula.
4. **Count the misses.** Draw 200 random samples of 1,000 from the population and count how many of the 200 ranges ($\hat{p} \pm 1.96\,SE$) contain the truth. What count do you expect?
5. **Equal response.** In Workflow 3, change the response rates 0.60 and 0.20 to 0.30 and 0.30. What happens to the difference between "everyone asked" and "the people who answered", and why?
6. **Name the bias.** An analyst reports the average session length of users, using only users who completed onboarding. What kind of bias is it, and what group does the number describe?

<details><summary>Answers</summary>

1. $n \approx 0.9604 / 0.02^2 = 2{,}401$ for plus or minus 2 points, and $0.9604 / 0.01^2 = 9{,}604$ for plus or minus 1 point. Halving the margin quadruples the sample.
2. Everyone is on the list, so both blocks draw from the whole population and behave alike. The population changes too (every person now supports A with probability 62%), so the truth moves to 61.88% and both estimates converge to it (61.66% and 61.71% at 100,000). The bias came from the frame leaving 70% of the people out, and it disappears when the frame covers everyone.
3. Quadrupling 1,000 to 4,000 halves the standard error: the formula gives $\sqrt{0.3612 \times 0.6388 / 4000} = 0.76\%$, half of 1.52%.
4. About 190 of 200 should cover the truth (95%), and a count between about 184 and 196 is ordinary; five runs of this experiment gave 188, 187, 190, 194 and 186. A count of 150 or of 200 would suggest the code, not luck, is off.
5. The two estimates become almost the same. If listed and other people answer equally often, the answerers are a random subset of everyone asked, so non-response adds noise but no bias.
6. Survivorship (a selection effect): the number describes users who *completed onboarding*, not all users who signed up, and it probably overstates the typical session because the people who left early are missing.

</details>

### Independent Challenge

A lender trains a model to predict default and wants to know how well it works. Repayment is known only for applicants who were **approved**, and the model decides who is approved. Build a simulation with a hidden risk for each applicant, a model score that sees the risk through noise, and approval of the safest 40% by score. Report the default rate and the AUC on (a) everyone, (b) the approved applicants only, and (c) a random 5% group that is approved whatever the score. Say which of the three a lender can actually observe, and which tells the truth about the model on all applicants.

<details><summary>Architectural Discussion</summary>

A reference simulation (NumPy and scikit-learn):

```python
# Selective labels: the lender sees repayment only for the applicants it approved (a simulation).
import numpy as np
from sklearn.metrics import roc_auc_score
rng = np.random.default_rng(11)
n = 200_000
risk = rng.normal(size=n)                      # a hidden "true risk" of each applicant
p_default = 1 / (1 + np.exp(-(-1.6 + 1.2 * risk)))
default = rng.random(n) < p_default
score = risk + rng.normal(scale=0.8, size=n)   # the model's score: the risk seen through noise
approved = score < np.quantile(score, 0.40)    # approve the safest 40% by score
explore = rng.random(n) < 0.05                 # a random 5% approved whatever the score
seen = approved | explore
print(f"default rate: everyone {default.mean():.1%}, approved by the model {default[approved].mean():.1%}, random 5% {default[explore].mean():.1%}")
print(f"AUC on everyone:          {roc_auc_score(default, score):.3f}")
print(f"AUC on the approved only: {roc_auc_score(default[approved], score[approved]):.3f}")
print(f"AUC on the random 5%:     {roc_auc_score(default[explore], score[explore]):.3f}")
print(f"people whose outcome is seen: {seen.mean():.1%}")
```

```text
default rate: everyone 21.9%, approved by the model 10.0%, random 5% 22.2%
AUC on everyone:          0.714
AUC on the approved only: 0.621
AUC on the random 5%:     0.706
people whose outcome is seen: 43.0%
```

- **Only the approved applicants' outcomes are seen** (and the random 5%), so the lender's numbers come from the approved group: a default rate of 10.0% and an AUC of 0.621, which look better on defaults and worse on discrimination than the truth for everyone (21.9% and 0.714).
- **Both numbers are biased in opposite ways for the same reason.** The model chose the approved, so they are the people it already thought were safe: few defaults, and a narrow range of scores, which makes it harder to tell the good from the bad (a loss of discrimination called range restriction).
- **The random 5% group is the repair.** It was approved regardless of the model, so it is a random sample of all applicants: a default rate of 22.2% and an AUC of 0.706, close to the truth, with only the noise of a smaller sample. The cost is a few more risky loans; the benefit is an honest evaluation. The same idea, a small random exploration group, appears again in the modules on experiments and on bandits.
- **Do not trust the direction without checking it.** In another simulation (a model that is better or worse, a different approval rate) the sizes change; build the experiment rather than assume it.

</details>

---

## 7. Common Mistakes and Troubleshooting

- **Believing a bigger sample fixes a biased one.** It makes the wrong answer more precise. Always ask who is in the frame first.
- **Treating a convenience sample as random.** Rows that were easy to get (the first 10,000, the users who logged in, one region) are not a random draw from the population you care about; say what they represent.
- **Ignoring non-response.** A 24% reply rate means three quarters of the people did not answer, and they may differ from those who did. Report the response rate and compare the groups.
- **Confusing the standard deviation with the standard error.** The standard deviation describes how people differ; the standard error describes how much an *estimate* changes between samples, and is smaller by $\sqrt{n}$.
- **Using the standard error of a random sample on a non-random one.** The formula measures noise only; on a biased sample it gives a narrow range around the wrong value.
- **Reading a 95% range as "a 95% chance the truth is in here".** It describes how the method behaves over many samples (Module 03).
- **Dropping the filter that defined the sample.** If you removed customers who churned in the first week, the population is now "customers who lasted a week", and conclusions must say so.
- **Weighting without checking the assumptions.** Weights fix the mix of groups you reached; they assume the people within a group who answered resemble those who did not.

---

## 8. Operational Validation Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: A dashboard shows 4.1% conversion from 2 million sessions, with a tiny error bar. Do you trust it?</strong></summary>

Ask who the sessions are. If they exclude visitors who blocked analytics or who left before the tracking script loaded, the 4.1% describes the visitors who could be seen. The error bar covers only the noise; the missing visitors are a bias it cannot show.

</details>

<details><summary><strong>Checkpoint 2: A survey was sent to 5,000 customers and 400 replied. What do you report?</strong></summary>

The response rate (8%), who replied compared with who did not (plan, region, tenure, from the customer table), the estimate with its standard error, and a statement of the assumption that answerers resemble non-answerers within each group. If the groups differ a lot, show the estimate weighted by group as well.

</details>

<details><summary><strong>Checkpoint 3: Your model's test set has 50,000 rows and an AUC of 0.91, but the test rows came from the same week as the training rows. What is the risk?</strong></summary>

The noise is small, but the test set may not represent the future: customers, prices or products change. The estimate is precise about this week. Add a later period as a final check ([Module 03: Cross-Validation](../../01-ml-foundations-and-evaluation/03-cross-validation-k-fold-stratified-and-time-based/README.md) covers time-based splits).

</details>

### Checkpoint Quiz

1. What is the difference between noise and bias in an estimate, and which one grows smaller as the sample grows?
2. By what factor does the standard error change if the sample size is multiplied by 9?
3. Why did the 2.38 million replies of the 1936 *Literary Digest* poll not make its forecast accurate?
4. What does a weight in post-stratification equal, and what can it not repair?
5. Name two ways a model evaluation can suffer from selective labels, and one design that avoids it.

<details><summary>Answers</summary>

1. Noise is the random variation between samples and shrinks like $1/\sqrt{n}$. Bias is a systematic gap that does not shrink however large the sample.
2. It is divided by 3, because the standard error falls like $1/\sqrt{n}$ and $\sqrt{9} = 3$.
3. The questionnaires went to readers, car owners and telephone users, and only about a quarter came back, from people who may differ from those who did not reply. Both the sample and the response were biased (Squire, 1988), and a large number of biased answers only gives a precise wrong number.
4. The population share of a group divided by its share of the sample. It repairs the mix of groups that are in the sample; it cannot repair a group that is missing, and it assumes that within a group the answerers resemble the others.
5. For example, evaluating a loan model only on approved loans and evaluating a fraud model only on transactions that were investigated. A small random exploration group, for which the outcome is always recorded whatever the model says, gives an unbiased estimate.

</details>

---

## 9. Interview Practice

> [!interview]
> A product manager says "we have 10 million rows, so the average is accurate". How do you respond?

<details><summary>What a strong answer covers</summary>

- Separate noise from bias: 10 million rows make the sampling error very small, but they say nothing about who is in the data.
- Ask how the rows were collected and who is missing (logged-out users, other regions, people who left); say what population the average describes.
- Offer a check: compare a few columns of the sample with the known population, or collect a small random sample and compare.
- Mention that the narrow error bar is a reason to be careful, not a reason to trust it.

</details>

> [!interview]
> How do you evaluate a model whose outcomes are only observed for the cases it accepted?

<details><summary>What a strong answer covers</summary>

- Name the problem (selective labels, a kind of selection bias): metrics on the accepted cases are biased and show a restricted range of scores.
- Keep a small random exploration group that is accepted regardless of the model, and evaluate on it; weight by its sampling probability if the group is not uniform.
- Use the approved cases for monitoring but not as the only evidence; state the cost of exploration and the size needed for the metric you care about.

</details>

---

> [!cheatsheet] From Samples to Populations — Master Cheat Sheet
> ### 1. Noise vs. Bias
> - **Sampling Error (Noise):** Random fluctuation across draws; shrinks at $O(1/\sqrt{n})$ via $SE(\hat{p}) = \sqrt{p(1-p)/n}$ or $SE(\bar{x}) = s/\sqrt{n}$.
> - **Bias:** Systematic offset between the sampled frame/respondents and the target population; does **not** shrink with $n$.
> - **Finite Population Correction:** Multiply $SE$ by $\sqrt{(N-n)/(N-1)}$ when $n > 0.1 N$.
>
> ### 2. Recovering from Bias
> - **Post-Stratification Weight:** $w_g = P_{\text{pop}}(g) / P_{\text{sample}}(g)$ (requires $P_{\text{sample}}(g) > 0$ and ignorable non-response within group $g$).
> - **Selective Labels:** Maintain a small random exploration cohort whose ground-truth outcome is always observed.
>
> ### 3. Pre-Analysis Audit Checklist
> - [ ] Define the target population explicitly before querying any table
> - [ ] Audit coverage gaps between the sampling frame and target population
> - [ ] Check response rates across key segments (tenure, platform, region)
> - [ ] Verify whether outcomes are missing-not-at-random (selective labels)

---

### Try It Live (Browser Python)

Run this pure-Python simulation comparing a biased large sample against a smaller simple random sample and post-stratification reweighting:

```python
import math
import random

random.seed(42)

# Population: 30% Group A (62% positive), 70% Group B (25% positive)
# True population rate = 0.30 * 0.62 + 0.70 * 0.25 = 0.361
true_rate = 0.30 * 0.62 + 0.70 * 0.25

def draw_unit(group):
    p = 0.62 if group == "A" else 0.25
    return 1 if random.random() < p else 0

# 1. Large biased sample (10,000 rows, 80% from Group A due to frame bias)
n_biased = 10_000
biased_a = [draw_unit("A") for _ in range(int(0.8 * n_biased))]
biased_b = [draw_unit("B") for _ in range(int(0.2 * n_biased))]
p_biased = (sum(biased_a) + sum(biased_b)) / n_biased
se_biased = math.sqrt(p_biased * (1 - p_biased) / n_biased)

# 2. Small random sample (500 rows, 30% A / 70% B)
n_rand = 500
rand_a = [draw_unit("A") for _ in range(int(0.3 * n_rand))]
rand_b = [draw_unit("B") for _ in range(int(0.7 * n_rand))]
p_rand = (sum(rand_a) + sum(rand_b)) / n_rand
se_rand = math.sqrt(p_rand * (1 - p_rand) / n_rand)

# 3. Post-stratified estimate on the biased sample using true group shares
p_hat_a = sum(biased_a) / len(biased_a)
p_hat_b = sum(biased_b) / len(biased_b)
p_weighted = 0.30 * p_hat_a + 0.70 * p_hat_b

print(f"True population rate:       {true_rate:.4f}")
print(f"Biased large sample (n=10k): {p_biased:.4f} +/- {1.96*se_biased:.4f} (off by {p_biased - true_rate:+.4f})")
print(f"Random small sample (n=500): {p_rand:.4f} +/- {1.96*se_rand:.4f} (off by {p_rand - true_rate:+.4f})")
print(f"Post-stratified biased:     {p_weighted:.4f} (off by {p_weighted - true_rate:+.4f})")
```

---

## Interview questions

> [!interview]
> **A dashboard reports a 4.1% conversion rate across 2 million sessions with a tiny error bar ($\pm 0.03\%$). Why might this number still be untrustworthy?**  
> Sampling error shrinks with $1/\sqrt{n}$, so 2 million rows produce a tiny standard error, but the error bar only measures random draw variation. If the tracking script missed ad-blocker users, mobile webview traffic, or bounced sessions before firing, the 4.1% suffers from coverage/measurement bias that no increase in $n$ can fix.

> [!interview]
> **When can post-stratification weights rescue a biased survey, and when do they fail?**  
> Post-stratification reweights observed groups by $w_g = P_{\text{pop}}(g)/P_{\text{sample}}(g)$. It repairs known demographic/segment imbalance *if* every segment has non-zero representation and respondents within each group are representative of non-respondents. It fails completely if a segment has zero observations or if non-response depends on the outcome itself within a stratum.

> [!interview]
> **How do you evaluate a credit-approval or fraud model when outcomes are only observed for approved/investigated cases?**  
> This is the selective-labels problem. Evaluating only on accepted cases yields biased metrics with range restriction. The principled fix is to route a small, fixed random exploration slice (e.g., 1–2%) through without model gating so ground-truth labels are observed unbiasedly, using inverse propensity weighting if sampling probabilities vary.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question From Samples to Populations Quiz](/practice/quiz/ml-stat-samples-to-populations/).

<details>
<summary><strong>1. If you multiply a simple random sample's size by 16, by what factor does its standard error shrink?</strong></summary>

It shrinks by a factor of $\sqrt{16} = 4$, because $SE \propto 1/\sqrt{n}$.
</details>

<details>
<summary><strong>2. What is the worst-case sample size needed for a 95% margin of error of $\pm 0.02$ on a proportion?</strong></summary>

Using $p = 0.5$, $n \approx \frac{1.96^2 \times 0.25}{0.02^2} = \frac{0.9604}{0.0004} = 2{,}401$ independent observations.
</details>

<details>
<summary><strong>3. Why did the 1936 *Literary Digest* poll fail despite receiving 2.38 million responses?</strong></summary>

Its sampling frame (magazine subscribers, car owners, telephone directories) skewed wealthier than the electorate, and its 24% response rate introduced severe non-response bias—both pushing toward Landon.
</details>

<details>
<summary><strong>4. Why does analyzing only churned or only retained customers distort churn-driver analysis?</strong></summary>

Studying only retained customers is survivorship bias: you exclude the exact outcome group needed for comparison, mistaking traits common to survivors for universal truths.
</details>

<details>
<summary><strong>5. Can post-stratification fix a sample that completely missed rural users ($n_{\text{rural}} = 0$)?</strong></summary>

No. Post-stratification multiplies group estimates by $P_{\text{pop}}(g)/P_{\text{sample}}(g)$, which is undefined when $P_{\text{sample}}(g) = 0$; it cannot invent data for an unobserved stratum.
</details>

<details>
<summary><strong>6. What is the finite population correction factor, and when does it matter?</strong></summary>

$\sqrt{(N-n)/(N-1)}$. It reduces the standard error when the sample $n$ is a substantial fraction of a finite population $N$ (typically $n > 0.1N$).
</details>

## Summary

- **Sampling Design Over Size:** Bias is a systematic gap from frame coverage, self-selection, non-response, or selective labels; more rows from the same flawed process never reduce it.
- **Noise Scales at $1/\sqrt{n}$:** Standard error drops with the square root of sample size, requiring $4\times$ the data to halve uncertainty.
- **Post-Stratification Limits:** Reweighting corrects observed group imbalances only when every group is sampled and within-group non-response is ignorable.
- **Selective Labels Need Exploration:** Evaluating gating models requires a small random exploration cohort with unconditionally observed outcomes.

## Further Reading and Sources

- [Squire, "Why the 1936 *Literary Digest* Poll Failed", *Public Opinion Quarterly* 52(1):125 to 133 (1988)](https://academic.oup.com/poq/article-abstract/52/1/125/1873690) — the analysis of the failure; its abstract states the conclusion about the sample and the response.
- [The Literary Digest (Wikipedia)](https://en.wikipedia.org/wiki/The_Literary_Digest) — the size of the poll, the mailing lists, the forecast, and the explanations given for the failure.
- [1936 United States presidential election (Wikipedia)](https://en.wikipedia.org/wiki/1936_United_States_presidential_election) — the popular vote and the account of the poll.
- [OpenIntro Statistics (free textbook)](https://www.openintro.org/book/os/) — Chapter 1 has sections on data collection principles and on sampling principles and strategies.

## Next

Continue to **[Module 01: The Law of Large Numbers and the Central Limit Theorem](../01-the-law-of-large-numbers-and-the-central-limit-theorem/README.md)**, which explains why the average of a random sample settles down and why its noise has the shape used throughout this module.
