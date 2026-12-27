# Module 04: Hypothesis Testing, P-Values and Power: What a Significant Result Does and Does Not Tell You

<!-- hero: hld -->
**Track 11: Probability & Statistics for ML · Lesson 5 of 9** · Prerequisites: [Module 02: Estimation: Bias, Variance and Maximum Likelihood](../02-estimation-bias-variance-and-maximum-likelihood/README.md) and [Module 03: Confidence Intervals](../03-confidence-intervals/README.md)

> [!sixty]
> 1. **A $p$-value is $P(\text{data as extreme} \mid H_0)$, not $P(H_0 \mid \text{data})$.** It measures compatibility with the null hypothesis, not the probability that an effect is real or important.
> 2. **Statistical power ($1 - \beta$) must be planned up front.** Underpowered tests miss real effects and suffer from the *significance filter* (Type M error)—the few wins that pass $p < 0.05$ wildly overestimate the true effect.
> 3. **Effect size, variance, $\alpha$, and $n$ are coupled.** Halving the minimum detectable effect requires $4\times$ the sample size.
> 4. **Multiple testing inflates false positives exponentially.** Running $m = 20$ independent null tests at $\alpha = 0.05$ gives $1 - 0.95^{20} = 64.2\%$ chance of at least one false win.
> 5. **Peeking is multiple testing over time.** Stopping an A/B test the moment $p < 0.05$ inflates the false-positive rate from 5% to $\sim 14\%$–$19\%$ unless sequential methods are used.

> **Prerequisites:** [Module 02: Estimation: Bias, Variance and Maximum Likelihood](../02-estimation-bias-variance-and-maximum-likelihood/README.md) (an estimate is one draw from a recipe's spread of answers) and [Module 03: Confidence Intervals](../03-confidence-intervals/README.md) (the standard error, and what a procedure's "95%" means).  
> **Estimated Reading Time:** 55 minutes  
> **Target Audience:** Learners who run or read A/B tests, "significant" model improvements and p-values, and want to know what a p-value answers, why a test can miss a real effect, and how looking at the data more than once, or testing many things, manufactures false wins

> [!TIP]
> **The Golden Rule of Hypothesis Testing:** **A p-value answers one narrow question: if there were truly no effect (and the model's assumptions held), how often would chance alone produce a result at least this extreme? It is not the probability that there is no effect, and it says nothing about how big the effect is.** Whether a test can find a real effect is its *power*, and it has to be planned before the data are collected: a test with low power misses most real effects, and the ones it does find are overstated. Fix the sample size and the number of looks in advance, and count every test you run.

## Roadmap

"Statistically significant ($p < 0.05$)" is the most abused phrase in applied ML and experimentation. Teams routinely misread $p$-values as null probabilities, ship underpowered studies whose few "wins" are inflated noise, and manufacture false positives by peeking daily or testing dozens of metrics.

After this lecture you will be able to:
- Define $H_0$, test statistics, $p$-values, Type I ($\alpha$) and Type II ($\beta$) errors, and statistical power ($1 - \beta$).
- Explain the duality between two-sided hypothesis tests and $(1 - \alpha)$ confidence intervals.
- Quantify the significance filter (Type M error) in underpowered experiments.
- Control false positives under multiple comparisons (Bonferroni, Benjamini-Hochberg FDR) and avoid optional stopping.

> [!key]
> A $p$-value measures how surprising the data are assuming $H_0$ is true; trustworthy decisions require pre-specified power, effect-size intervals, and explicit correction for multiple tests or repeated looks.

<!-- play: ml-ab-power-lab -->

---

## Why This Matters

Every "the new model is better", "the variant won" and "this feature is significant" rests on a test, and a test turns a number into a yes or a no. That is useful and dangerous in equal parts. Module 03 said how far an estimate can wander; this module asks the other question: **is the thing we see compatible with nothing going on, and how large must a study be to notice a real effect?**

Four things you will meet again and again come from this one idea:

- **The reading of "p = 0.03".** It does not mean a 3% chance that the effect is not real. The case study shows that a famous replication project found 36% of its replications statistically significant, against 97% of the originals, and the American Statistical Association had to publish a statement on what a p-value is not.
- **A real effect that the test misses.** A test with 50% power finds a real effect half the time. The program below runs a real, half-standard-deviation effect through a test with 30 users per group and gets p = 0.1005: "not significant", with the effect right there.
- **The significance filter.** Among the experiments that *do* reach significance, the estimated effect is too big, most of all when power is low (Workflow 3). A small study that found a large effect usually shrinks on repetition.
- **Wins manufactured by looking.** Twenty tests of effects that do not exist give at least one "significant" result 64% of the time. Checking an A/B test every morning and stopping at the first p below 0.05 turns a 5% error rate into about 14% with five looks and 19% with ten.

---

## 1. Architectural Mental Model: A Question Asked of the Data, with Chance as the Reference

> [!model]
> Think of a hypothesis test as **a smoke alarm calibrated to a silent room ($H_0$)**: the $p$-value tells you how unlikely the current smoke reading is *if there is no fire*, not the probability that your house is safe. If you install 20 alarms or check the sensor every minute, you will hear false alarms.

A test starts from a **null hypothesis** $H_0$: a specific, boring claim such as "the two variants convert at the same rate" or "the model's improvement is zero". You compute a **test statistic** that measures how far the data are from $H_0$, and then ask how often chance alone, in a world where $H_0$ is true, would produce a statistic that far away or farther. That fraction is the **p-value**. If it is small, the data are hard to reconcile with $H_0$, and you reject it. If it is not small, you have learned only that the data are *compatible* with $H_0$, which is not the same as showing that $H_0$ is true.

**Step 1: Formulate the Null and Compute the p-Value**

```mermaid
flowchart TD
    A["Question:<br/>is there an effect?"] --> B["Null hypothesis H0:<br/>no effect (specific claim)"]
    B --> C["Collect data,<br/>compute test statistic"]
    C --> D["p-value: how often chance alone<br/>goes this far if H0 is true"]
```

**Step 2: Decision and Power Check**

```mermaid
flowchart TD
    D["p-value"] --> E{"p <= alpha?"}
    E -->|"yes"| F["Reject H0:<br/>data do not fit no effect"]
    E -->|"no"| G["Do not reject H0:<br/>not proof of no effect"]
    G --> H["Was power high enough to<br/>detect a meaningful effect?"]
```

### The Vocabulary

| Word | Meaning | Typical value or formula |
| :--- | :--- | :--- |
| **Null hypothesis** $H_0$ | The claim of no effect, to be tested | $\mu_B - \mu_A = 0$ |
| **Alternative** $H_1$ | What you suspect instead | $\mu_B - \mu_A \neq 0$ (two-sided) or $> 0$ (one-sided) |
| **Test statistic** | How far the data are from $H_0$, in standard errors | $z = \dfrac{\text{estimate} - \text{null value}}{\text{SE}}$ |
| **p-value** | The probability, if $H_0$ is true, of a statistic at least as extreme as the one observed | two-sided: $2\,P(Z > \lvert z\rvert)$ |
| **Significance level** $\alpha$ | The false-positive rate you accept: reject when $p \le \alpha$ | 0.05 by convention, not by law |
| **Type I error** | Rejecting $H_0$ when it is true (a false positive) | happens with probability $\alpha$ |
| **Type II error** | Failing to reject $H_0$ when it is false (a miss) | probability $\beta$ |
| **Power** | The chance of rejecting $H_0$ when a real effect of a given size exists | $1 - \beta$, planned at 0.8 or 0.9 |
| **Effect size** | How big the effect is, in the units of the data or in standard deviations | $d = \dfrac{\mu_B - \mu_A}{\sigma}$ |

### The Four Outcomes

| | **Test rejects** $H_0$ | **Test does not reject** $H_0$ |
| :--- | :--- | :--- |
| **No real effect** ($H_0$ true) | **False positive** (Type I), probability $\alpha$ | Correct, probability $1 - \alpha$ |
| **A real effect** ($H_0$ false) | **Hit**, probability = power $= 1 - \beta$ | **Miss** (Type II), probability $\beta$ |

The two error rates are not symmetric and not linked by any law: $\alpha$ is chosen by you, and $\beta$ depends on the size of the effect, the sample size and the spread, none of which you control after the data are in. That is why power is a *planning* quantity.

### The Test Statistic

For a difference of two means with a known (or well-estimated) spread, the recipe is the one of Module 03 turned around:

$$z = \frac{\hat{\delta} - 0}{\text{SE}}, \qquad \text{SE} = \sigma\sqrt{\tfrac{1}{n_A} + \tfrac{1}{n_B}}$$

and $|z| > 1.96$ is the same event as "the 95% interval of the difference excludes 0". With two groups of $n$ per group and a spread $\sigma$, the standard error is $\sigma\sqrt{2/n}$. For two conversion rates the standard error uses the rate pooled over both groups, because the null hypothesis says the groups share one rate. With the spread estimated from the data, the normal reference is replaced by the $t$ distribution, and the unequal-spread version is Welch's (Module 03's challenge).

### The p-Value as a Count: The Permutation Test

If $H_0$ says the two groups come from the same population, the group labels are interchangeable. So shuffle the labels, recompute the difference, and repeat thousands of times: the p-value is the fraction of shuffles that produced a difference at least as large as the one you observed. No formula is needed, and the meaning is on display: *how often does chance alone, shuffling the labels, do as well as the real data?* The program in section 4 does exactly this.

### Under No Effect, p-Values Are Spread Evenly

If $H_0$ is true and the test's assumptions hold, the p-value is equally likely to be anywhere between 0 and 1: 5% of experiments land below 0.05, 10% below 0.10, and so on. That is what "a 5% false-positive rate" *means*. When a real effect exists, p-values pile up near 0, and the more power the test has, the more they pile up (Workflow 1). A p-value of 0.5 therefore does not "support" $H_0$: it is exactly what a world with no effect produces half the time, and also what a small test of a real effect produces often.

### What Decides Power

Power depends on four quantities, and the first three are in the sample-size formula. For a two-sided test with two equal groups of $n$, effect $d$ in standard deviations and $\alpha = 0.05$, the test statistic is centred at $d\sqrt{n/2}$ when the effect is real, so

$$\text{power} \;\approx\; \Phi\!\left(d\sqrt{n/2} - 1.96\right), \qquad n \;\approx\; \frac{2\,(z_{1-\alpha/2} + z_{1-\beta})^2}{d^2}\ \text{per group}$$

| Ingredient | Effect on power | Cost of changing it |
| :--- | :--- | :--- |
| **Effect size** $d$ | A bigger effect is easier to see. **Halving the effect quadruples the sample needed** | You do not control the world's effect, only the smallest one you care to detect |
| **Sample size** $n$ | More data, less noise: the standard error shrinks like $1/\sqrt{n}$ | Time, users, money |
| **Spread** $\sigma$ | Less noise helps exactly as a larger effect does | Cleaner metrics, better measurement, averaging within users |
| **Level** $\alpha$ | A looser level (0.10) raises power; a stricter one (0.01) lowers it | More false positives |

The constants: $(1.96 + 0.8416)^2 = 7.849$ for 80% power and $(1.96 + 1.2816)^2 = 10.51$ for 90%. For $d = 0.5$ that gives $2 \times 7.849/0.25 = 62.8$, about 63 per group with the normal formula and 64 with the exact $t$ distribution (Workflow 2).

### A Test Is a Confidence Interval Seen From the Other Side

The 95% interval of Module 03 contains exactly the values that a two-sided test at $\alpha = 0.05$ would *not* reject. So "the interval excludes 0" and "$p < 0.05$ for the null of no difference" are one fact, and the interval is the more informative of the two, because it also shows the size and the range of effects that are still compatible with the data. Workflow 4 puts both next to each other.

### Many Tests and Many Looks

Each test run at level $\alpha$ has an $\alpha$ chance of a false positive when there is nothing to find. With $m$ independent tests the probability of at least one false positive, the **family-wise error rate**, is $1 - (1-\alpha)^m$: 22.6% for 5 tests, 53.7% for 15 and **64.2% for 20**. Two standard responses:

| Response | What it does | When to use it |
| :--- | :--- | :--- |
| **Bonferroni** | Test each at $\alpha/m$ (0.0025 for 20 tests), which keeps the chance of *any* false positive near $\alpha$ | A few tests, where a single false positive is costly |
| **False discovery rate** (for example the Benjamini-Hochberg procedure) | Controls the expected *share* of false positives among the results declared significant | Many tests, exploratory work, results that can be re-tested |

Looking at the same experiment repeatedly is the same problem in time: each look is another test. Stopping at the first significant look inflates the false-positive rate, and it grows with every additional look (section 4).

---

## 2. Systematic Reference and Comparison Grids

### What a p-Value Is and Is Not

> [!pitfall]
> **Equating "$p > 0.05$" with "No Effect":** Failing to reject $H_0$ in an underpowered test (e.g., 30% power) does not prove the treatment does nothing—it only means the experiment lacked the sample size to separate signal from noise. Always check the confidence interval to see whether a practically meaningful effect is still plausible.

| Sentence | Verdict |
| :--- | :--- |
| "If there were no effect, a result at least this extreme would occur about 3% of the time." | **Correct** for $p = 0.03$. |
| "There is a 3% probability that the null hypothesis is true." | **Wrong.** The p-value is computed assuming $H_0$ is true; it cannot also be the probability that it is. |
| "There is a 97% probability that the effect is real." | **Wrong**, for the same reason. How likely a real effect is also depends on how many of the ideas tested were real to begin with (Workflow 5). |
| "The probability that the result was due to chance is 3%." | **Wrong.** It is the probability of a result this extreme *if* chance is the whole story, not the probability that chance is the whole story. |
| "$p > 0.05$ shows there is no effect." | **Wrong.** The test may simply have been too small (power). Absence of evidence is not evidence of absence. |
| "$p = 0.001$ means the effect is large." | **Wrong.** With enough data a tiny effect gives a tiny $p$ (Workflow 4). Look at the size of the effect and its interval. |
| "$p = 0.049$ and $p = 0.051$ are different findings." | **Wrong.** They are nearly identical evidence; 0.05 is a convention, not a cliff. |

### Which Test for Which Data

| You have | Use | Watch for |
| :--- | :--- | :--- |
| Two groups of numbers (time on page, revenue per user) | **Welch's $t$ test** (Module 03) | Heavy skew and outliers at small $n$ |
| The same units measured twice (before and after) | A **paired $t$ test** on the differences | Treating the two measurements as independent loses power |
| Two conversion rates | A **two-proportion $z$ test**, or a chi-square or exact test for small counts | Few successes: use an exact test, as for intervals (Module 03) |
| Counts in categories | A **chi-square test** | Small expected counts |
| No tidy formula, or doubt about the distribution | A **permutation test** (this module) or the bootstrap (Module 07) | Needs enough data to shuffle |
| Ranks, or data too odd for a mean | A **Mann-Whitney test** | It compares the whole distributions (does one tend to be larger), not medians |
| Many rows per user, session or store | A test on the **per-unit averages** (Module 03, Workflow 5) | Treating rows as independent makes $p$ far too small |

### Choosing $\alpha$ and Power for the Decision

| Situation | A false positive costs | A miss costs | So |
| :--- | :--- | :--- | :--- |
| Shipping a cheap, reversible UI tweak | Little: you can roll it back | Little | $\alpha = 0.05$ or looser, 80% power |
| Changing the price, or a risky model in production | A lot | A lot | Stricter $\alpha$, 90% power, a larger sample |
| Screening hundreds of ideas | Many wasted follow-ups | Missing a few winners | Control the false discovery rate; confirm the winners with a second test |
| A safety or compliance check | A false alarm | A real failure goes unnoticed | Make the *miss* rate small: raise power, or test for *equivalence* |

### What to Do About Many Tests

| Situation | Remedy |
| :--- | :--- |
| One planned primary metric plus a few secondary ones | Name the primary metric in advance; treat the rest as exploratory |
| Slicing by segment, country, device, day | Count each slice as a test; correct, or label the finding a hypothesis for the next experiment |
| Checking the experiment repeatedly | Fix the sample size in advance, or use a sequential method designed for repeated looks (alpha spending, always-valid $p$-values) |
| Hundreds of tests | Control the false discovery rate and re-test the winners |

---

## 3. Real Case Study: Statistics' Own Warning, and 100 Replications

Two sources frame everything in this module. The first is a statement by the American Statistical Association on how p-values are misused; the second is a project that re-ran 100 published psychology experiments and reported what happened to the "significant" results. Both were confirmed through Crossref or Europe PMC; the quantities below are the ones the sources state.

**The ASA statement.** Wasserstein and Lazar, "The ASA's Statement on p-Values: Context, Process, and Purpose", *The American Statistician* 70(2):129 to 133 (2016), lists six principles. In short:

| # | The principle, paraphrased |
| :---: | :--- |
| 1 | A p-value can indicate how incompatible the data are with a specified statistical model |
| 2 | A p-value is not the probability that the hypothesis under study is true, nor the probability that the data were produced by chance alone |
| 3 | Conclusions and decisions should not rest only on whether a p-value passes a threshold |
| 4 | Proper inference needs full reporting and transparency |
| 5 | A p-value, or statistical significance, does not measure the size of an effect or the importance of a result |
| 6 | By itself, a p-value is not a good measure of evidence about a model or hypothesis |

**The replication project.** The Open Science Collaboration, "Estimating the reproducibility of psychological science", *Science* 349(6251):aac4716 (2015), repeated **100 experimental and correlational studies** from three psychology journals, using high-powered designs and the original materials where available. The abstract reports:

| What | Result |
| :--- | :--- |
| Original studies with a statistically significant result | **97%** |
| Replications with a statistically significant result | **36%** |
| Size of the replication effects against the originals | **Half the magnitude** |
| Original effect sizes inside the 95% interval of the replication's | 47% |
| Effects subjectively rated as having replicated the original | 39% |

A caution from the literature: Patil, Peng and Leek, *Perspectives on Psychological Science* 11:539 to 544 (2016), argue that the headline "36%" is a narrow reading of the results: 77% of the replication effect sizes were within a 95% prediction interval computed from the original effect size. They add that when the original studies are imprecise, a broad range of replication results is consistent with them, so a replication can "succeed" without telling you much about the size, or the existence, of the true effect.

**Step 1: Publication Bias Inflates Original Effects**

```mermaid
flowchart LR
    A["Many studies,<br/>modest power"] --> B["Only significant ones<br/>get written up"]
    B --> C["Published effects<br/>are exaggerated"]
```

**Step 2: Larger Replications Shrink the Effect**

```mermaid
flowchart TD
    C["Published effects<br/>are exaggerated"] --> D["Larger-sample replication<br/>finds ~half the effect"]
    D --> E["Fewer replications<br/>reach significance"]
```

### What to Take From It

1. **"Significant" is a statement about compatibility with a model, not a verdict.** The six principles are all ways of saying that a p-value is one number about one model, and it needs the effect size, the interval, the design and the full list of tests that were run.
2. **Filtering on significance inflates effects.** A literature that keeps mostly significant results of modest-power studies will contain effects that are too large. The replication effects being half the size is what the filter of Workflow 3 predicts, though the project cannot say how much of the decline is the filter and how much is other causes.
3. **A bigger sample answers a different question.** The replications had high power, so a replication that fails to reach significance is informative about the effect's size in a way that a small original study's "significant" was not.
4. **None of this says that testing is useless.** It says that the test must be planned (power, a stopping rule, one primary question) and read with an interval and an effect size beside the p-value.

---

## 4. Tests, Power, Many Tests and Peeking, in Four Languages (`carousel`)

The program does **not** use real data. It uses a small fixed random generator (the state times 48271, modulo $2^{31}-1$, written out in every language so that all four draw the same numbers and print the same text). Experiment 1 is one A/B experiment with 30 users per group and a real difference of 5 (half a standard deviation of 10), whose p-value is found by shuffling the group labels 4,000 times and counting. Experiment 2 runs 5,000 experiments for each of four settings and counts how often a $z$ test (spread known to be 1) rejects "no effect"; with the spread known, an experiment's estimated difference is one draw from a normal distribution (Module 01), so one draw stands for a whole experiment. Experiment 3 runs 5,000 studies of 20 tests where there is no real effect anywhere. Experiment 4 adds users in blocks of 10 per group, up to 100, with no real effect, looks after one, five or ten stages, and stops at the first significant look.

````carousel
```python
"""A p-value, power, many tests and peeking, all from simulated experiments (no real data).

Four experiments with a small fixed random generator (the same one in every language):
1. one A/B experiment and its p-value, found by counting shuffles of the group labels;
2. how often a test rejects "no effect" when there is none and when there is one (and how big the estimate looks when it does);
3. twenty tests of effects that do not exist: how many studies find at least one "significant" result;
4. looking at the data several times and stopping at the first "significant" look.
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


def total(values):
    result = 0.0
    for v in values:
        result += v
    return result


def mean(values):
    return total(values) / len(values)


# 1. one experiment: 30 users per group, the true difference is 5 (half a standard deviation of 10)
A = [normal(50, 10) for _ in range(30)]
B = [normal(55, 10) for _ in range(30)]
observed = mean(B) - mean(A)
pooled = A + B
SHUFFLES = 4_000
extreme = 0
for _ in range(SHUFFLES):
    for i in range(len(pooled) - 1, 0, -1):  # a Fisher-Yates shuffle of all 60 values
        j = int(uniform() * (i + 1))
        pooled[i], pooled[j] = pooled[j], pooled[i]
    difference = mean(pooled[30:]) - mean(pooled[:30])
    if abs(difference) >= abs(observed):
        extreme += 1
print("one experiment, 30 users per group (true difference 5, a standard deviation of 10)")
print(f"  group A mean {mean(A):.2f}, group B mean {mean(B):.2f}, observed difference {observed:.2f}")
print(f"  {SHUFFLES} shuffles of the group labels: {extreme} gave a difference at least as large, in either direction")
print(f"  p-value = {extreme}/{SHUFFLES} = {extreme / SHUFFLES:.4f}")

# 2. the rejection rate of a test with known spread (z test), 5,000 experiments per row. With the spread known, the estimated difference
# of two groups of n is itself normal, centred on the true effect with spread sqrt(2/n): one draw stands for a whole experiment.
EXPERIMENTS = 5_000
Z_CRIT = 1.96
print(f"{EXPERIMENTS} experiments per row, standardised units (spread 1), reject when |z| > {Z_CRIT}:")
print(f"  {'true effect':>12s}{'per group':>11s}{'rejects':>10s}{'average |estimate| when it rejects':>38s}")
for effect, n in ((0.0, 30), (0.5, 30), (0.5, 64), (0.2, 64)):
    rejected = 0
    estimate_sum = 0.0
    standard_error = math.sqrt(2 / n)
    for _ in range(EXPERIMENTS):
        estimate = normal(effect, standard_error)
        if abs(estimate / standard_error) > Z_CRIT:
            rejected += 1
            estimate_sum += abs(estimate)
    average = f"{estimate_sum / rejected:.2f}" if rejected else "-"
    print(f"  {effect:12.1f}{n:11d}{rejected / EXPERIMENTS * 100:9.2f}%{average:>38s}")

# 3. twenty tests in every study, none of them has a real effect
TESTS = 20
BONFERRONI = 3.0233  # the two-sided 0.05 / 20 = 0.0025 point of the normal distribution
print(f"{EXPERIMENTS} studies of {TESTS} tests each, no real effect anywhere:")
print(f"  {'threshold':>22s}{'studies with a false positive':>32s}{'false positives per study':>28s}")
counts = [[0, 0], [0, 0]]  # per threshold: studies with at least one, all false positives
for _ in range(EXPERIMENTS):
    zs = [abs(normal(0, 1)) for _ in range(TESTS)]
    for k, threshold in enumerate((Z_CRIT, BONFERRONI)):
        hits = sum(1 for z in zs if z > threshold)
        counts[k][0] += hits > 0
        counts[k][1] += hits
for k, label in enumerate((f"|z| > {Z_CRIT}", f"|z| > {BONFERRONI} (Bonferroni)")):
    print(f"  {label:>22s}{counts[k][0] / EXPERIMENTS * 100:31.2f}%{counts[k][1] / EXPERIMENTS:28.2f}")

# 4. peeking: no real effect, 100 users per group, tested at several looks, stopping at the first |z| > 1.96
print(f"{EXPERIMENTS} experiments with no real effect, 100 users per group, in blocks of 10; stop at the first look that is 'significant':")
schedules = (("one look, at 100", (100,)), ("five looks, every 20", (20, 40, 60, 80, 100)),
             ("ten looks, every 10", (10, 20, 30, 40, 50, 60, 70, 80, 90, 100)))
stopped = [0, 0, 0]
for _ in range(EXPERIMENTS):
    running = 0.0
    z_at = {}
    for block in range(1, 11):
        running += normal(0, math.sqrt(20))  # the sum of the 10 user-to-user differences added in this block, each of variance 2
        z_at[block * 10] = running / math.sqrt(2 * block * 10)
    for k, (_, looks) in enumerate(schedules):
        if any(abs(z_at[n]) > Z_CRIT for n in looks):
            stopped[k] += 1
for k, (label, _) in enumerate(schedules):
    print(f"  {label:>22s}{stopped[k] / EXPERIMENTS * 100:9.2f}% of experiments declare an effect")
```

<!-- slide -->

```typescript
// A p-value, power, many tests and peeking, all from simulated experiments (no real data)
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

function total(values: number[]): number {
  let result = 0.0;
  for (const v of values) result += v;
  return result;
}

const mean = (values: number[]) => total(values) / values.length;

// 1. one experiment: 30 users per group, the true difference is 5 (half a standard deviation of 10)
const A = Array.from({ length: 30 }, () => normal(50, 10));
const B = Array.from({ length: 30 }, () => normal(55, 10));
const observed = mean(B) - mean(A);
const pooled = [...A, ...B];
const SHUFFLES = 4_000;
let extreme = 0;
for (let s = 0; s < SHUFFLES; s++) {
  for (let i = pooled.length - 1; i > 0; i--) { // a Fisher-Yates shuffle of all 60 values
    const j = Math.floor(uniform() * (i + 1));
    [pooled[i], pooled[j]] = [pooled[j], pooled[i]];
  }
  const difference = mean(pooled.slice(30)) - mean(pooled.slice(0, 30));
  if (Math.abs(difference) >= Math.abs(observed)) extreme++;
}
console.log("one experiment, 30 users per group (true difference 5, a standard deviation of 10)");
console.log(`  group A mean ${mean(A).toFixed(2)}, group B mean ${mean(B).toFixed(2)}, observed difference ${observed.toFixed(2)}`);
console.log(`  ${SHUFFLES} shuffles of the group labels: ${extreme} gave a difference at least as large, in either direction`);
console.log(`  p-value = ${extreme}/${SHUFFLES} = ${(extreme / SHUFFLES).toFixed(4)}`);

// 2. the rejection rate of a test with known spread (z test), 5,000 experiments per row. With the spread known, the estimated difference
// of two groups of n is itself normal, centred on the true effect with spread sqrt(2/n): one draw stands for a whole experiment.
const EXPERIMENTS = 5_000;
const Z_CRIT = 1.96;
console.log(`${EXPERIMENTS} experiments per row, standardised units (spread 1), reject when |z| > ${Z_CRIT}:`);
console.log(`  ${"true effect".padStart(12)}${"per group".padStart(11)}${"rejects".padStart(10)}${"average |estimate| when it rejects".padStart(38)}`);
for (const [effect, n] of [[0.0, 30], [0.5, 30], [0.5, 64], [0.2, 64]]) {
  let rejected = 0;
  let estimateSum = 0.0;
  const standardError = Math.sqrt(2 / n);
  for (let e = 0; e < EXPERIMENTS; e++) {
    const estimate = normal(effect, standardError);
    if (Math.abs(estimate / standardError) > Z_CRIT) {
      rejected++;
      estimateSum += Math.abs(estimate);
    }
  }
  const average = rejected ? (estimateSum / rejected).toFixed(2) : "-";
  console.log(`  ${effect.toFixed(1).padStart(12)}${String(n).padStart(11)}${((rejected / EXPERIMENTS) * 100).toFixed(2).padStart(9)}%${average.padStart(38)}`);
}

// 3. twenty tests in every study, none of them has a real effect
const TESTS = 20;
const BONFERRONI = 3.0233; // the two-sided 0.05 / 20 = 0.0025 point of the normal distribution
console.log(`${EXPERIMENTS} studies of ${TESTS} tests each, no real effect anywhere:`);
console.log(`  ${"threshold".padStart(22)}${"studies with a false positive".padStart(32)}${"false positives per study".padStart(28)}`);
const counts = [[0, 0], [0, 0]]; // per threshold: studies with at least one, all false positives
for (let e = 0; e < EXPERIMENTS; e++) {
  const zs = Array.from({ length: TESTS }, () => Math.abs(normal(0, 1)));
  [Z_CRIT, BONFERRONI].forEach((threshold, k) => {
    const hits = zs.filter((z) => z > threshold).length;
    if (hits > 0) counts[k][0]++;
    counts[k][1] += hits;
  });
}
[`|z| > ${Z_CRIT}`, `|z| > ${BONFERRONI} (Bonferroni)`].forEach((label, k) => {
  console.log(`  ${label.padStart(22)}${((counts[k][0] / EXPERIMENTS) * 100).toFixed(2).padStart(31)}%${(counts[k][1] / EXPERIMENTS).toFixed(2).padStart(28)}`);
});

// 4. peeking: no real effect, 100 users per group, tested at several looks, stopping at the first |z| > 1.96
console.log(`${EXPERIMENTS} experiments with no real effect, 100 users per group, in blocks of 10; stop at the first look that is 'significant':`);
const schedules: [string, number[]][] = [
  ["one look, at 100", [100]],
  ["five looks, every 20", [20, 40, 60, 80, 100]],
  ["ten looks, every 10", [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]],
];
const stopped = [0, 0, 0];
for (let e = 0; e < EXPERIMENTS; e++) {
  let running = 0.0;
  const zAt: number[] = new Array(101).fill(0);
  for (let block = 1; block <= 10; block++) {
    running += normal(0, Math.sqrt(20)); // the sum of the 10 user-to-user differences added in this block, each of variance 2
    zAt[block * 10] = running / Math.sqrt(2 * block * 10);
  }
  schedules.forEach(([, looks], k) => {
    if (looks.some((n) => Math.abs(zAt[n]) > Z_CRIT)) stopped[k]++;
  });
}
schedules.forEach(([label], k) => {
  console.log(`  ${label.padStart(22)}${((stopped[k] / EXPERIMENTS) * 100).toFixed(2).padStart(9)}% of experiments declare an effect`);
});
```

<!-- slide -->

```go
// A p-value, power, many tests and peeking, all from simulated experiments (no real data)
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

func total(values []float64) float64 {
	result := 0.0
	for _, v := range values {
		result += v
	}
	return result
}

func mean(values []float64) float64 { return total(values) / float64(len(values)) }

func main() {
	// 1. one experiment: 30 users per group, the true difference is 5 (half a standard deviation of 10)
	pooled := make([]float64, 60)
	for i := 0; i < 30; i++ {
		pooled[i] = normal(50, 10)
	}
	for i := 30; i < 60; i++ {
		pooled[i] = normal(55, 10)
	}
	meanA, meanB := mean(pooled[:30]), mean(pooled[30:])
	observed := meanB - meanA
	const shuffles = 4000
	extreme := 0
	for s := 0; s < shuffles; s++ {
		for i := len(pooled) - 1; i > 0; i-- { // a Fisher-Yates shuffle of all 60 values
			j := int(uniform() * float64(i+1))
			pooled[i], pooled[j] = pooled[j], pooled[i]
		}
		difference := mean(pooled[30:]) - mean(pooled[:30])
		if math.Abs(difference) >= math.Abs(observed) {
			extreme++
		}
	}
	fmt.Println("one experiment, 30 users per group (true difference 5, a standard deviation of 10)")
	fmt.Printf("  group A mean %.2f, group B mean %.2f, observed difference %.2f\n", meanA, meanB, observed)
	fmt.Printf("  %d shuffles of the group labels: %d gave a difference at least as large, in either direction\n", shuffles, extreme)
	fmt.Printf("  p-value = %d/%d = %.4f\n", extreme, shuffles, float64(extreme)/shuffles)

	// 2. the rejection rate of a test with known spread (z test), 5,000 experiments per row. With the spread known, the estimated difference
	// of two groups of n is itself normal, centred on the true effect with spread sqrt(2/n): one draw stands for a whole experiment.
	const experiments = 5000
	const zCrit = 1.96
	fmt.Printf("%d experiments per row, standardised units (spread 1), reject when |z| > %v:\n", experiments, zCrit)
	fmt.Printf("  %12s%11s%10s%38s\n", "true effect", "per group", "rejects", "average |estimate| when it rejects")
	rows := []struct {
		effect float64
		n      int
	}{{0.0, 30}, {0.5, 30}, {0.5, 64}, {0.2, 64}}
	for _, row := range rows {
		rejected := 0
		estimateSum := 0.0
		standardError := math.Sqrt(2 / float64(row.n))
		for e := 0; e < experiments; e++ {
			estimate := normal(row.effect, standardError)
			if math.Abs(estimate/standardError) > zCrit {
				rejected++
				estimateSum += math.Abs(estimate)
			}
		}
		average := "-"
		if rejected > 0 {
			average = fmt.Sprintf("%.2f", estimateSum/float64(rejected))
		}
		fmt.Printf("  %12.1f%11d%9.2f%%%38s\n", row.effect, row.n, float64(rejected)/experiments*100, average)
	}

	// 3. twenty tests in every study, none of them has a real effect
	const tests = 20
	const bonferroni = 3.0233 // the two-sided 0.05 / 20 = 0.0025 point of the normal distribution
	fmt.Printf("%d studies of %d tests each, no real effect anywhere:\n", experiments, tests)
	fmt.Printf("  %22s%32s%28s\n", "threshold", "studies with a false positive", "false positives per study")
	thresholds := []float64{zCrit, bonferroni}
	var withHit, allHits [2]int
	for e := 0; e < experiments; e++ {
		zs := make([]float64, tests)
		for i := range zs {
			zs[i] = math.Abs(normal(0, 1))
		}
		for k, threshold := range thresholds {
			hits := 0
			for _, z := range zs {
				if z > threshold {
					hits++
				}
			}
			if hits > 0 {
				withHit[k]++
			}
			allHits[k] += hits
		}
	}
	labels := []string{fmt.Sprintf("|z| > %v", zCrit), fmt.Sprintf("|z| > %v (Bonferroni)", bonferroni)}
	for k, label := range labels {
		fmt.Printf("  %22s%31.2f%%%28.2f\n", label, float64(withHit[k])/experiments*100, float64(allHits[k])/experiments)
	}

	// 4. peeking: no real effect, 100 users per group, tested at several looks, stopping at the first |z| > 1.96
	fmt.Printf("%d experiments with no real effect, 100 users per group, in blocks of 10; stop at the first look that is 'significant':\n", experiments)
	schedules := []struct {
		label string
		looks []int
	}{
		{"one look, at 100", []int{100}},
		{"five looks, every 20", []int{20, 40, 60, 80, 100}},
		{"ten looks, every 10", []int{10, 20, 30, 40, 50, 60, 70, 80, 90, 100}},
	}
	stopped := make([]int, len(schedules))
	for e := 0; e < experiments; e++ {
		running := 0.0
		zAt := make([]float64, 101)
		for block := 1; block <= 10; block++ {
			running += normal(0, math.Sqrt(20)) // the sum of the 10 user-to-user differences added in this block, each of variance 2
			zAt[block*10] = running / math.Sqrt(2*float64(block*10))
		}
		for k, schedule := range schedules {
			for _, n := range schedule.looks {
				if math.Abs(zAt[n]) > zCrit {
					stopped[k]++
					break
				}
			}
		}
	}
	for k, schedule := range schedules {
		fmt.Printf("  %22s%9.2f%% of experiments declare an effect\n", schedule.label, float64(stopped[k])/experiments*100)
	}
}
```

<!-- slide -->

```csharp
// A p-value, power, many tests and peeking, all from simulated experiments (no real data)
// (the same program as the Python tab, with a small fixed random generator so that every language draws the same numbers).
using System;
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

double Total(double[] values, int start, int count)
{
    double result = 0.0;
    for (int i = start; i < start + count; i++) result += values[i];
    return result;
}

double Mean(double[] values, int start, int count) => Total(values, start, count) / count;

// 1. one experiment: 30 users per group, the true difference is 5 (half a standard deviation of 10)
var pooled = new double[60];
for (int i = 0; i < 30; i++) pooled[i] = Normal(50, 10);
for (int i = 30; i < 60; i++) pooled[i] = Normal(55, 10);
double meanA = Mean(pooled, 0, 30), meanB = Mean(pooled, 30, 30);
double observed = meanB - meanA;
const int Shuffles = 4_000;
int extreme = 0;
for (int s = 0; s < Shuffles; s++)
{
    for (int i = pooled.Length - 1; i > 0; i--) // a Fisher-Yates shuffle of all 60 values
    {
        int j = (int)(Uniform() * (i + 1));
        (pooled[i], pooled[j]) = (pooled[j], pooled[i]);
    }
    double difference = Mean(pooled, 30, 30) - Mean(pooled, 0, 30);
    if (Math.Abs(difference) >= Math.Abs(observed)) extreme++;
}
Console.WriteLine("one experiment, 30 users per group (true difference 5, a standard deviation of 10)");
Console.WriteLine($"  group A mean {meanA:F2}, group B mean {meanB:F2}, observed difference {observed:F2}");
Console.WriteLine($"  {Shuffles} shuffles of the group labels: {extreme} gave a difference at least as large, in either direction");
Console.WriteLine($"  p-value = {extreme}/{Shuffles} = {(double)extreme / Shuffles:F4}");

// 2. the rejection rate of a test with known spread (z test), 5,000 experiments per row. With the spread known, the estimated difference
// of two groups of n is itself normal, centred on the true effect with spread sqrt(2/n): one draw stands for a whole experiment.
const int Experiments = 5_000;
const double ZCrit = 1.96;
Console.WriteLine($"{Experiments} experiments per row, standardised units (spread 1), reject when |z| > {ZCrit}:");
Console.WriteLine($"  {"true effect",12}{"per group",11}{"rejects",10}{"average |estimate| when it rejects",38}");
foreach (var (effect, n) in new[] { (0.0, 30), (0.5, 30), (0.5, 64), (0.2, 64) })
{
    int rejected = 0;
    double estimateSum = 0.0;
    double standardError = Math.Sqrt(2.0 / n);
    for (int e = 0; e < Experiments; e++)
    {
        double estimate = Normal(effect, standardError);
        if (Math.Abs(estimate / standardError) > ZCrit)
        {
            rejected++;
            estimateSum += Math.Abs(estimate);
        }
    }
    string average = rejected > 0 ? (estimateSum / rejected).ToString("F2") : "-";
    Console.WriteLine($"  {effect,12:F1}{n,11}{(double)rejected / Experiments * 100,9:F2}%{average,38}");
}

// 3. twenty tests in every study, none of them has a real effect
const int Tests = 20;
const double Bonferroni = 3.0233; // the two-sided 0.05 / 20 = 0.0025 point of the normal distribution
Console.WriteLine($"{Experiments} studies of {Tests} tests each, no real effect anywhere:");
Console.WriteLine($"  {"threshold",22}{"studies with a false positive",32}{"false positives per study",28}");
double[] thresholds = { ZCrit, Bonferroni };
var withHit = new int[2];
var allHits = new int[2];
for (int e = 0; e < Experiments; e++)
{
    var zs = new double[Tests];
    for (int i = 0; i < Tests; i++) zs[i] = Math.Abs(Normal(0, 1));
    for (int k = 0; k < 2; k++)
    {
        int hits = zs.Count(z => z > thresholds[k]);
        if (hits > 0) withHit[k]++;
        allHits[k] += hits;
    }
}
string[] labels = { $"|z| > {ZCrit}", $"|z| > {Bonferroni} (Bonferroni)" };
for (int k = 0; k < 2; k++)
{
    Console.WriteLine($"  {labels[k],22}{(double)withHit[k] / Experiments * 100,31:F2}%{(double)allHits[k] / Experiments,28:F2}");
}

// 4. peeking: no real effect, 100 users per group, tested at several looks, stopping at the first |z| > 1.96
Console.WriteLine($"{Experiments} experiments with no real effect, 100 users per group, in blocks of 10; stop at the first look that is 'significant':");
var schedules = new (string Label, int[] Looks)[]
{
    ("one look, at 100", new[] { 100 }),
    ("five looks, every 20", new[] { 20, 40, 60, 80, 100 }),
    ("ten looks, every 10", new[] { 10, 20, 30, 40, 50, 60, 70, 80, 90, 100 }),
};
var stopped = new int[schedules.Length];
for (int e = 0; e < Experiments; e++)
{
    double running = 0.0;
    var zAt = new double[101];
    for (int block = 1; block <= 10; block++)
    {
        running += Normal(0, Math.Sqrt(20)); // the sum of the 10 user-to-user differences added in this block, each of variance 2
        zAt[block * 10] = running / Math.Sqrt(2.0 * block * 10);
    }
    for (int k = 0; k < schedules.Length; k++)
    {
        if (schedules[k].Looks.Any(n => Math.Abs(zAt[n]) > ZCrit)) stopped[k]++;
    }
}
for (int k = 0; k < schedules.Length; k++)
{
    Console.WriteLine($"  {schedules[k].Label,22}{(double)stopped[k] / Experiments * 100,9:F2}% of experiments declare an effect");
}
```
````

**Observed output (identical in Python 3.13.14, Node 24, Go 1.22 and .NET 10):**

```text
one experiment, 30 users per group (true difference 5, a standard deviation of 10)
  group A mean 50.38, group B mean 54.51, observed difference 4.13
  4000 shuffles of the group labels: 402 gave a difference at least as large, in either direction
  p-value = 402/4000 = 0.1005
5000 experiments per row, standardised units (spread 1), reject when |z| > 1.96:
   true effect  per group   rejects    average |estimate| when it rejects
           0.0         30     5.32%                                  0.60
           0.5         30    48.30%                                  0.71
           0.5         64    80.94%                                  0.56
           0.2         64    20.40%                                  0.45
5000 studies of 20 tests each, no real effect anywhere:
               threshold   studies with a false positive   false positives per study
              |z| > 1.96                          63.68%                        0.99
  |z| > 3.0233 (Bonferroni)                           4.28%                        0.04
5000 experiments with no real effect, 100 users per group, in blocks of 10; stop at the first look that is 'significant':
        one look, at 100     4.86% of experiments declare an effect
    five looks, every 20    14.06% of experiments declare an effect
     ten looks, every 10    18.88% of experiments declare an effect
```

What to notice:

- **A real effect, and the test says "not significant".** The true difference is 5, the observed one is 4.13, and 402 of the 4,000 shuffles produced a difference at least that large in either direction, so $p = 0.1005$. Nothing is wrong with the data or the test: with 30 users per group, a half-standard-deviation effect is found only about half the time. A p-value above 0.05 does not show that nothing is there.
- **With no effect, the test rejects about 5% of the time.** 5.32% in 5,000 experiments (the theory is exactly 5%; the noise on a rate near 5% in 5,000 repetitions is about 0.3 points). That is what $\alpha$ means.
- **Power is the rate at which a real effect is found.** With $d = 0.5$ and 30 per group the test rejects **48.30%** of the time (theory 49.1%): a coin flip. With 64 per group it rejects **80.94%** (theory 80.7%), the usual "80% power" design. With the smaller effect $d = 0.2$ and 64 per group it rejects **20.40%** (theory 20.5%): four real effects in five are missed.
- **The ones that are found are too big.** Among the rejections the average size of the estimate is **0.71** for a true effect of 0.5 with 30 per group (42% too large), 0.56 with 64 per group, and **0.45** for a true effect of 0.2 (more than twice the truth). Even with no effect at all, the "significant" results have an average size of **0.60**: to reach $|z| > 1.96$ with a standard error of 0.26, an estimate has to be at least 0.51 away from zero.
- **Twenty tests find something 64% of the time.** 63.68% of the studies have at least one false positive (theory $1 - 0.95^{20} = 64.15\%$), with 0.99 false positives per study on average (theory $20 \times 0.05 = 1$). The Bonferroni threshold 3.0233 brings it down to 4.28% (theory 4.88%), and 0.04 false positives per study (theory 0.05).
- **Looking again and again manufactures significance.** With no effect at all, one look at the end finds an "effect" in 4.86% of experiments, **five looks in 14.06%** and **ten looks in 18.88%**. The same data, the same null hypothesis: only the number of times you were allowed to stop changed. (A far larger simulation, a million experiments, gives 5.0%, 14.2% and 19.3%; the program's numbers are within about one standard error of those, which is what 5,000 experiments allow.)

---

## 5. Practical Hands-On Verification Workflows (Python 3.13, NumPy 2.5.5, pandas 3.1.2, SciPy 1.18.1)

### Workflow 1: Where p-Values Land With and Without an Effect

```python
# Workflow 1: where p-values land. 20,000 experiments with no real effect and 20,000 with a real effect of half a standard
# deviation, 30 users per group, each analysed with Welch's t test. If nothing is going on, p-values are spread evenly over 0 to 1
# (so 5% land below 0.05 by construction); a real effect pushes them towards 0.
import numpy as np
import pandas as pd
from scipy import stats

rng = np.random.default_rng(31)
REPEATS, N = 20_000, 30
control = rng.normal(0, 1, size=(REPEATS, N))
no_effect = rng.normal(0, 1, size=(REPEATS, N))
real_effect = rng.normal(0.5, 1, size=(REPEATS, N))
p_null = stats.ttest_ind(no_effect, control, axis=1, equal_var=False).pvalue
p_real = stats.ttest_ind(real_effect, control, axis=1, equal_var=False).pvalue

edges = [0, 0.01, 0.05, 0.10, 0.25, 0.50, 0.75, 1.0]
labels = [f"{lo:.2f} to {hi:.2f}" for lo, hi in zip(edges[:-1], edges[1:])]
table = pd.DataFrame({
    "p-value between": labels,
    "no real effect (%)": np.histogram(p_null, bins=edges)[0] / REPEATS * 100,
    "effect of 0.5 (%)": np.histogram(p_real, bins=edges)[0] / REPEATS * 100,
})
print(table.round(1).to_string(index=False))
print()
print(f"below 0.05: {np.mean(p_null < 0.05) * 100:.1f}% with no effect, {np.mean(p_real < 0.05) * 100:.1f}% with the effect")
print(f"median p-value: {np.median(p_null):.2f} with no effect, {np.median(p_real):.3f} with the effect")
```

**Observed Output:**

```text
p-value between  no real effect (%)  effect of 0.5 (%)
   0.00 to 0.01                 1.1               24.2
   0.01 to 0.05                 3.9               23.9
   0.05 to 0.10                 5.0               12.7
   0.10 to 0.25                15.0               16.9
   0.25 to 0.50                25.1               12.0
   0.50 to 0.75                24.7                6.0
   0.75 to 1.00                25.3                4.3

below 0.05: 4.9% with no effect, 48.1% with the effect
median p-value: 0.50 with no effect, 0.056 with the effect
```

What to notice:

- **With no effect the p-values are flat.** 1.1% fall in 0 to 0.01, 3.9% in 0.01 to 0.05, about 25% in each quarter of the range above 0.25: each bin holds about its own width. 4.9% fall below 0.05, which is $\alpha$ doing its job, and the median is 0.50.
- **With a real effect of 0.5 and 30 users per group they pile up near 0**, but not all the way. 48.1% fall below 0.05 (the power) and the median p-value is 0.056: **half of the experiments of a real, half-standard-deviation effect do not reach significance.**
- **Many real effects land in the grey zone.** 12.7% of the experiments with the effect fall between 0.05 and 0.10 and 16.9% between 0.10 and 0.25. A result in that zone is the usual shape of a real but under-powered finding.
- **A p-value under 0.05 appears in both worlds.** A p-value between 0.01 and 0.05 is 3.9% of the no-effect experiments and 23.9% of the real-effect ones, about six times as likely with an effect, which is some evidence but far from the "97% sure" a careless reading gives. If real effects and no effects were equally common, 3.9 against 23.9 would mean about 14% of the results in this band are false positives; if real effects are rarer, the share is higher (Workflow 5).

### Workflow 2: Power and Sample Size

```python
# Workflow 2: power. The exact power of a two-sided, two-sample t test (equal group sizes) comes from the noncentral t
# distribution; the sample size for 80% power comes from searching it, and is compared with the quick normal formula
# n = 2 (1.96 + 0.8416)^2 / d^2 per group (d is the effect in standard deviations). One cell is checked by simulation.
import numpy as np
import pandas as pd
from scipy import stats


def power(d, n, alpha=0.05):
    df = 2 * n - 2
    critical = stats.t.ppf(1 - alpha / 2, df)
    shift = d * np.sqrt(n / 2)
    return 1 - stats.nct.cdf(critical, df, shift) + stats.nct.cdf(-critical, df, shift)


sizes = [10, 20, 30, 50, 64, 100, 200]
table = pd.DataFrame({"per group": sizes})
for d in (0.2, 0.5, 0.8):
    table[f"d = {d}"] = [power(d, n) * 100 for n in sizes]
print(table.round(1).to_string(index=False))
print()
rows = []
for d in (0.2, 0.5, 0.8):
    n = next(n for n in range(2, 5_000) if power(d, n) >= 0.80)
    rows.append({"effect d": d, "per group (exact t)": n, "per group (normal formula)": 2 * (1.96 + 0.8416) ** 2 / d**2})
print(pd.DataFrame(rows).round(1).to_string(index=False))
print()
rng = np.random.default_rng(32)
a = rng.normal(0, 1, size=(20_000, 64))
b = rng.normal(0.5, 1, size=(20_000, 64))
simulated = np.mean(stats.ttest_ind(b, a, axis=1).pvalue < 0.05) * 100
print(f"check: d = 0.5 with 64 per group, simulated power {simulated:.1f}%, exact {power(0.5, 64) * 100:.1f}%")
```

**Observed Output:**

```text
 per group  d = 0.2  d = 0.5  d = 0.8
        10      7.1     18.5     39.5
        20      9.5     33.8     69.3
        30     11.9     47.8     86.1
        50     16.8     69.7     97.7
        64     20.2     80.1     99.4
       100     29.1     94.0    100.0
       200     51.4     99.9    100.0

 effect d  per group (exact t)  per group (normal formula)
      0.2                  394                       392.4
      0.5                   64                        62.8
      0.8                   26                        24.5

check: d = 0.5 with 64 per group, simulated power 80.0%, exact 80.1%
```

What to notice:

- **A medium effect ($d = 0.5$) needs 64 per group for 80% power**, as the program of section 4 found (80.94%) and the exact calculation confirms (80.1%; a simulation of 20,000 tests gives 80.0%).
- **A small effect ($d = 0.2$) needs 394 per group**, six times as many, because the effect is 2.5 times smaller and the sample grows with the square of that factor ($2.5^2 = 6.25$). At 200 per group the power for $d = 0.2$ is still 51.4%.
- **A large effect ($d = 0.8$) needs only 26 per group**, but a test that small has little power against anything more modest: at 20 per group, 69.3% for $d = 0.8$ and 33.8% for $d = 0.5$.
- **The normal formula is a good shortcut.** It gives 392.4, 62.8 and 24.5, each slightly under the exact $t$ answers, because the $t$ distribution has heavier tails at small samples.
- **Power is not "more is always better".** From 100 to 200 per group the power for $d = 0.5$ goes from 94.0% to 99.9%: extra users past the plan buy almost nothing for that effect, and are better spent on a smaller effect or a second experiment.

### Workflow 3: The Significance Filter

```python
# Workflow 3: the significance filter. A real effect of 0.3 standard deviations is estimated again and again with different
# sample sizes. Only the experiments that come out "significant" get reported, and among those the estimate is too big, most of
# all when the test has little power (the standard error is the exact one for known spread 1, so no t distribution is needed).
import numpy as np
import pandas as pd

rng = np.random.default_rng(33)
TRUE, REPEATS = 0.3, 1_000_000
rows = []
for n in (20, 50, 100, 200, 400):
    se = np.sqrt(2 / n)
    estimate = rng.normal(TRUE, se, size=REPEATS)
    significant = np.abs(estimate / se) > 1.96
    kept = estimate[significant]
    rows.append({
        "per group": n,
        "power (%)": significant.mean() * 100,
        "average estimate if significant": kept.mean(),
        "overstated by": kept.mean() / TRUE,
        "wrong sign among significant (%)": (kept < 0).mean() * 100,
    })
print(pd.DataFrame(rows).round(2).to_string(index=False))
```

**Observed Output:**

```text
 per group  power (%)  average estimate if significant  overstated by  wrong sign among significant (%)
        20      15.72                             0.77           2.56                              1.15
        50      32.35                             0.52           1.74                              0.09
       100      56.43                             0.40           1.33                              0.00
       200      85.05                             0.33           1.09                              0.00
       400      98.86                             0.30           1.01                              0.00
```

What to notice:

- **The estimate among the significant results is too big, and most so when power is low.** A true effect of 0.3 estimated with 20 per group (power 15.7%) averages 0.77 among the significant results: **2.56 times** the truth. With 100 per group (power 56.4%) it is 1.33 times; with 200 (85%) it is 1.09 times; with 400 (98.9%) it is 1.01 times.
- **Some significant results point the wrong way.** With 20 per group, 1.15% of the significant results have the wrong sign (a "significant" decrease when the true effect is an increase). With 50 or more per group this is negligible.
- **This is the mechanism behind shrinking effects.** When only the significant results are reported (or chosen for shipping), the first number you see is the biggest of many, and the next measurement, free of the filter, will be smaller. The same mechanism applies to the "winner" of an A/B test that tested many variants.
- **The cure is power, or to ignore the filter.** Plan for adequate power, report the effect with its interval whether or not it is significant, and shrink an estimate that came from a small, selected result before you rely on it.

### Workflow 4: Tests for Two Conversion Rates, and the Interval Beside Them

```python
# Workflow 4: tests for two conversion rates (a two-sample z test with the pooled standard error, the usual test for A/B rates),
# set beside the interval of the difference of Module 03. The last row is a huge test with a tiny difference.
import numpy as np
import pandas as pd
from scipy import stats

rows = []
for label, k_a, k_b, n in (
    ("480 vs 530 of 10,000", 480, 530, 10_000),
    ("480 vs 560 of 10,000", 480, 560, 10_000),
    ("500,000 vs 504,000 of 10,000,000", 500_000, 504_000, 10_000_000),
):
    p_a, p_b = k_a / n, k_b / n
    pooled = (k_a + k_b) / (2 * n)
    z = (p_b - p_a) / np.sqrt(pooled * (1 - pooled) * 2 / n)
    p_value = 2 * stats.norm.sf(abs(z))
    se = np.sqrt(p_a * (1 - p_a) / n + p_b * (1 - p_b) / n)
    rows.append({
        "test": label,
        "difference (points)": (p_b - p_a) * 100,
        "z": z,
        "p-value": p_value,
        "95% interval of the difference (points)": f"{(p_b - p_a - 1.96 * se) * 100:.3f} to {(p_b - p_a + 1.96 * se) * 100:.3f}",
    })
pd.options.display.float_format = "{:.4g}".format
print(pd.DataFrame(rows).to_string(index=False))
```

**Observed Output:**

```text
                            test  difference (points)     z   p-value 95% interval of the difference (points)
            480 vs 530 of 10,000                  0.5 1.615    0.1064                         -0.107 to 1.107
            480 vs 560 of 10,000                  0.8 2.548   0.01084                          0.185 to 1.415
500,000 vs 504,000 of 10,000,000                 0.04 4.096 4.201e-05                          0.021 to 0.059
```

What to notice:

- **The test and the interval agree.** For 480 against 530 of 10,000 the difference is 0.5 points, $z = 1.615$, $p = 0.1064$, and the interval, $-0.107$ to $1.107$, includes 0. For 480 against 560 it is 0.8 points, $z = 2.548$, $p = 0.0108$, and the interval, 0.185 to 1.415, excludes 0. These are the two cases of Module 03's overlap workflow, now with a p-value on each.
- **The two can differ in the last decimal.** The test's standard error pools the two rates (the null says they are equal) and the interval's does not, so at the margin one may be just above 1.96 and the other just below. When they disagree, report the interval and the size.
- **A tiny effect can have a tiny p-value.** The third row has 10 million users per arm and a difference of 0.04 points (5.00% against 5.04%, a relative uplift of 0.8%). $z = 4.096$ and $p = 4.2 \times 10^{-5}$: very significant, and the interval, 0.021 to 0.059 points, says the uplift is somewhere between nothing much and a little more. Whether it is worth shipping is a question about money, not statistics.
- **So a p-value is never enough.** The first row has the bigger effect and the worse p-value, the third has the smaller effect and the smaller p-value. Report the difference and its interval, and let the p-value come third.

### Workflow 5: How Many "Significant" Results Are Real?

```python
# Workflow 5: of the results that come out "significant", how many are real? It depends on how many of the ideas tested were
# real to begin with (the prior share) and on the power: share real = power * prior / (power * prior + alpha * (1 - prior)).
# One cell is checked by simulation: 100,000 experiments, 10% of them with a real effect of 0.5, 64 per group.
import numpy as np
import pandas as pd

ALPHA = 0.05
rows = []
for prior in (0.5, 0.1, 0.01):
    row = {"real ideas among those tested": f"{prior:.0%}"}
    for power in (0.8, 0.5, 0.3):
        row[f"power {power:.0%}"] = power * prior / (power * prior + ALPHA * (1 - prior)) * 100
    rows.append(row)
print("share of significant results that are real (%):")
print(pd.DataFrame(rows).round(1).to_string(index=False))

rng = np.random.default_rng(35)
REPEATS, N = 100_000, 64
real = rng.random(REPEATS) < 0.10
se = np.sqrt(2 / N)
estimate = rng.normal(np.where(real, 0.5, 0.0), se)
significant = np.abs(estimate / se) > 1.96
print()
print(f"simulated: {significant.sum()} significant results, {real[significant].mean() * 100:.1f}% of them real "
      f"(power {significant[real].mean() * 100:.1f}%, false positive rate {significant[~real].mean() * 100:.1f}%)")
```

**Observed Output:**

```text
share of significant results that are real (%):
real ideas among those tested  power 80%  power 50%  power 30%
                          50%       94.1       90.9       85.7
                          10%       64.0       52.6       40.0
                           1%       13.9        9.2        5.7

simulated: 12568 significant results, 63.8% of them real (power 80.6%, false positive rate 5.1%)
```

What to notice:

- **It depends on how many of your ideas were real.** The share of significant results that are real is $\dfrac{\text{power} \times \text{prior}}{\text{power} \times \text{prior} + \alpha(1-\text{prior})}$. If half the ideas tested are real and power is 80%, 94.1% of the significant results are real. If only **10%** of the ideas are real, it falls to **64.0%**: more than one in three "wins" is false at the 5% level.
- **Low power makes it worse.** At 10% real ideas and 30% power, only **40.0%** of the significant results are real. At 1% real ideas, fewer than one in seven (13.9%) at power 80%, and one in eighteen (5.7%) at power 30%.
- **The simulation agrees.** With 10% real effects of 0.5 and 64 per group, 63.8% of the 12,568 significant results are real (the formula says 64.0%), with power 80.6% and a false-positive rate of 5.1%.
- **This is why "p < 0.05" is not "95% sure".** The error rate $\alpha$ is a property of the test when there is no effect; the share of wins that are false depends on the world you are testing in as well. A team that tests many long shots should expect many false wins, and confirm them.

---

## 6. Hands-On Exercises and Independent Challenge

### Practical Exercises

1. **Reading a p-value.** A test returns $p = 0.03$. Which statement is correct? (a) There is a 3% chance that the null hypothesis is true. (b) If there were no effect, a result at least this extreme would occur about 3% of the time. (c) We are 97% sure the effect is real. (d) The effect is large.
2. **A $z$ test.** A sample of $n = 100$ has a mean of 103. The null value is 100 and the spread is known to be $\sigma = 15$. Compute $z$ and the two-sided p-value ($P(Z > 2.0) = 0.0228$). Is the result significant at 5%?
3. **The two errors.** A test has $\alpha = 0.05$ and 80% power. What is the probability of a false positive when there is no effect, and of a miss when the effect is real?
4. **Many tests.** You test 20 independent metrics, none of which has a real effect, each at $\alpha = 0.05$. What is the probability that at least one is "significant"? What is the Bonferroni threshold? What would the probability be for 5 metrics?
5. **Sample size.** How many users per group do you need for 80% power against $d = 0.5$ (normal formula, $2(1.96 + 0.8416)^2/d^2$)? What if the true effect is half that?
6. **Test and interval.** The 95% interval for a difference is 0.18 to 1.42. Without any further computation, would a two-sided 5% test reject (a) $H_0$: difference $= 0$, (b) $H_0$: difference $= 0.1$, (c) $H_0$: difference $= 0.5$?
7. **The base rate.** A team tests 200 ideas, 10% of which are real. Power is 80% and $\alpha = 0.05$. How many results are significant, and how many of those are real?
8. **Peeking.** A colleague checks an A/B test every morning for five days and stops as soon as $p < 0.05$. What is wrong with it, roughly how often will it declare a win when nothing is going on, and what is the fix?

<details><summary>Answers</summary>

1. **(b).** (a) and (c) confuse the probability of the data given $H_0$ with the probability of $H_0$ given the data. (d) is wrong because $p$ says nothing of size.
2. $\text{SE} = 15/\sqrt{100} = 1.5$, so $z = 3/1.5 = 2.0$ and the two-sided $p = 2 \times 0.0228 = 0.0455$. It is significant at 5%, by a thin margin ($2.0$ against the critical $1.96$); a one-sided test would give 0.0228, but the choice of side has to be made before the data.
3. A false positive: **5%** (that is $\alpha$). A miss: **20%** ($\beta = 1 - 0.8$).
4. $1 - 0.95^{20} = 0.6415$: **64.2%**. The Bonferroni threshold is $0.05/20 = 0.0025$ per test. For 5 metrics, $1 - 0.95^5 = 22.6\%$.
5. $2 \times 7.849/0.25 = 62.8$, so **63** per group (the exact $t$ calculation gives 64). Half the effect ($d = 0.25$) needs four times as many: $2 \times 7.849/0.0625 = 251$ per group.
6. The 95% interval excludes exactly the values a 5% test would reject. (a) **Rejected** (0 is below 0.18). (b) **Rejected** (0.1 is below 0.18). (c) **Not rejected** (0.5 is inside).
7. Real ideas: 20, found with 80% power, so 16. False ideas: 180, each with a 5% chance, so 9. Total 25 significant results, of which $16/25 = $ **64%** are real.
8. Each morning is another test, so the chance that *some* look is below 0.05 is larger than 5%: with five looks the program found 14.1% (a large simulation gives 14.2%), and with ten looks 18.9% (19.3%). The fix is to fix the sample size and the stopping time before the experiment (the planning of the challenge), or to use a sequential method built for repeated looks. Looking at a dashboard is fine; *acting* on each look as if it were the only one is the problem.

</details>

### Independent Challenge

Plan an A/B test. The baseline conversion rate is 5.0% and the smallest uplift worth detecting is to 5.5%. Use $\alpha = 0.05$ (two-sided) and 80% power. (1) Compute the visitors needed per arm with the formula $n = (z_{1-\alpha/2} + z_{1-\beta})^2\,[p_A(1-p_A) + p_B(1-p_B)]/(p_B - p_A)^2$. (2) Check by simulation that this size really gives 80% power, and find what happens at half that size. (3) Run the same test on data with **no** real difference, once analysed at the end and once "checked" at four equally spaced weekly looks, stopping at the first significant one. (4) What would you do if the traffic only allows half the planned size?

<details><summary>Architectural Discussion</summary>

A reference simulation (NumPy, pandas and SciPy):

```python
# Independent challenge: plan an A/B test. Baseline conversion 5.0%, the smallest uplift worth detecting is 5.5%, alpha 0.05,
# power 80%. The sample size per arm comes from the formula; its power is then checked by simulating the whole test.
# Then the same test is run on data with NO real difference, once analysed at the end and once "checked" every week.
import numpy as np
import pandas as pd
from scipy import stats

P_A, P_B, Z_ALPHA, Z_BETA = 0.05, 0.055, 1.96, 0.8416
n_formula = (Z_ALPHA + Z_BETA) ** 2 * (P_A * (1 - P_A) + P_B * (1 - P_B)) / (P_B - P_A) ** 2
N = int(np.ceil(n_formula))
print(f"visitors per arm from the formula: {n_formula:,.0f}")
print(f"for an uplift of 0.25 points instead of 0.5: {(Z_ALPHA + Z_BETA) ** 2 * (P_A * (1 - P_A) + 0.0525 * (1 - 0.0525)) / 0.0025 ** 2:,.0f}")
print()


def z_test(k_a, k_b, n):
    pooled = (k_a + k_b) / (2 * n)
    z = (k_b / n - k_a / n) / np.sqrt(pooled * (1 - pooled) * 2 / n)
    return z


rng = np.random.default_rng(36)
REPEATS = 20_000
rows = []
for label, n in (("planned size", N), ("half the planned size", N // 2)):
    k_a = rng.binomial(n, P_A, size=REPEATS)
    k_b = rng.binomial(n, P_B, size=REPEATS)
    rows.append({"scenario": f"real uplift to 5.5%, {label} ({n:,} per arm)", "tests that find it (%)": np.mean(np.abs(z_test(k_a, k_b, n)) > 1.96) * 100})

# no real difference: four weekly looks at a quarter, a half, three quarters and all of the planned size
weekly = [N // 4, N // 2, 3 * N // 4, N]
steps = np.diff([0] + weekly)
a_steps = rng.binomial(steps, P_A, size=(REPEATS, 4))
b_steps = rng.binomial(steps, P_A, size=(REPEATS, 4))
k_a, k_b = a_steps.cumsum(axis=1), b_steps.cumsum(axis=1)
z = np.array([z_test(k_a[:, i], k_b[:, i], weekly[i]) for i in range(4)]).T
rows.append({"scenario": "NO real difference, analysed once at the end", "tests that find it (%)": np.mean(np.abs(z[:, 3]) > 1.96) * 100})
rows.append({"scenario": "NO real difference, checked at 4 weekly looks", "tests that find it (%)": np.mean((np.abs(z) > 1.96).any(axis=1)) * 100})
pd.options.display.max_colwidth = 80
print(pd.DataFrame(rows).round(1).to_string(index=False))
```

```text
visitors per arm from the formula: 31,231
for an uplift of 0.25 points instead of 0.5: 122,122

                                                   scenario  tests that find it (%)
         real uplift to 5.5%, planned size (31,232 per arm)                    79.9
real uplift to 5.5%, half the planned size (15,616 per arm)                    50.7
               NO real difference, analysed once at the end                     5.1
              NO real difference, checked at 4 weekly looks                    12.9
```

- **The plan needs 31,231 visitors per arm**, 62,500 in all, to detect a half-point uplift on a 5% base. That is a lot of traffic for a small absolute change, and is the usual surprise of planning an A/B test.
- **Half the size gives a coin flip.** With 15,616 per arm, a real uplift to 5.5% is found only 50.7% of the time (the planned size gives 79.9%, matching the formula's 80%). A test that is too small is not "less sure", it is mostly *wrong*, in the direction of "no effect".
- **The size scales with the square of the effect.** To detect an uplift of only 0.25 points the same formula gives 122,122 per arm, just under four times as many.
- **Analysed once, the false-positive rate is 5.1%. Checked weekly, it is 12.9%.** The data and the null are the same; only the stopping rule differs. The honest design fixes the size and the stopping time first, or uses a method that accounts for the looks.
- **If traffic allows only half the planned size**, do not run the underpowered test and read the result as if it had been planned: choose a larger minimum effect (and say so), run longer, reduce the noise (a metric with less spread, per-user averaging), or accept a lower power with open eyes and report the interval rather than a verdict.
- **The formula uses the planning rates and the test uses the pooled rate**, so the realised power differs slightly from 80%; and the baseline rate itself is an estimate, so re-check the plan with a margin.
- **Your numbers will differ slightly** with another seed (20,000 simulated tests per row, so about $\pm 0.3$ points), but the pattern, 80% against 50% against 13%, should not.

</details>

---

## 7. Common Mistakes and Troubleshooting

- **Reading $p = 0.04$ as "96% sure" or "4% chance it is a fluke".** The p-value is computed *assuming* there is no effect. It is not the probability that there is none.
- **Reading $p > 0.05$ as "no effect".** The test may have had little power: with 30 users per group a real half-standard-deviation effect gives $p > 0.05$ about half the time. Say "not detected", look at the interval, and ask what size of effect the test could have seen.
- **Treating 0.05 as a cliff.** 0.049 and 0.051 are nearly the same evidence. Report the p-value, the effect and the interval, and let the decision weigh the cost.
- **Reporting a p-value without an effect size.** Significance is not importance (Workflow 4). Always say how big the difference is and how uncertain.
- **Running the test until it is significant.** Optional stopping turns 5% into about 14% (five looks) to 19% (ten looks) (section 4). Fix the sample size or the stopping rule in advance.
- **Testing many things and reporting the one that worked.** Many metrics, segments and variants are many tests. Declare the primary metric first, correct for the rest, and treat a surprising segment as a hypothesis for the next experiment.
- **Celebrating a big effect from a small test.** A significant result from a low-power test overstates the effect (Workflow 3). Expect it to shrink.
- **Computing "observed power" after the fact.** Power computed from the very effect you just observed is a one-to-one function of the p-value and adds no information. Plan power before the data, from the smallest effect you care about.
- **Choosing a one-sided test after seeing the direction.** The side must be chosen before the data; picking it afterwards halves the p-value and the honest error rate doubles.
- **Treating rows as independent units when they are not.** Several rows per user, session or store make $p$ far too small (Module 03, Workflow 5). Test at the level of the unit sampled.
- **Using "not significant" to claim two things are the same.** To argue for "no meaningful difference" show that the whole interval lies inside a margin you chose in advance (an equivalence test), not that a test failed to reject.

---

## 8. Operational Validation Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: Your A/B test ran for two weeks and shows $p = 0.08$. The product manager says "let's give it another week and see if it gets significant". What do you say?</strong></summary>

Adding time until the p-value crosses 0.05 is optional stopping: it makes a false positive much more likely than 5%. Better: say what the interval of the difference is, and whether the uplift worth having lies inside it. If the plan called for a size that was reached, $p = 0.08$ is the answer and the data cannot rule out "no effect" (nor a useful uplift). If the test was under-powered, report that, and plan a new test with a size and a stopping rule fixed in advance.

</details>

<details><summary><strong>Checkpoint 2: You looked at 15 metrics after a launch and one of them moved with $p = 0.04$. Do you ship?</strong></summary>

Not on that evidence alone. If the 15 metrics have no real change, the chance that at least one reaches $p < 0.05$ is $1 - 0.95^{15} = 53.7\%$, so a single hit among 15 is what chance produces about half the time. The Bonferroni threshold for 15 tests is $0.05/15 = 0.0033$, which 0.04 does not meet. Treat the metric as a hypothesis, and confirm it with a test planned for it.

</details>

<details><summary><strong>Checkpoint 3: A colleague says "our new model beat the old one with $p < 0.001$, so it is much better". What do you ask?</strong></summary>

How big is the difference, and what is its interval? A tiny $p$ means the difference is hard to explain by chance, not that it is large: with a big enough test set a difference of 0.1 points can give $p < 0.001$. Ask for the effect size and its interval, whether the comparison was paired on the same rows, how many models and variants were tried before this one was picked, and whether a difference of that size matters to the product.

</details>

### Checkpoint Quiz

1. What exactly does a p-value measure, and what does it not measure?
2. What are Type I and Type II errors, and what is power?
3. Name the four things that decide a test's power. By what factor does the sample have to grow to detect an effect half as large?
4. Why do many tests, or looking at the data many times, inflate the false-positive rate? Give the formula for $m$ independent tests.
5. Why are the effects found by under-powered tests overstated?

<details><summary>Answers</summary>

1. The probability, assuming the null hypothesis (and the model) is true, of a test statistic at least as extreme as the one observed. It is not the probability that the null is true, not the probability that the result was chance, and not a measure of the effect's size or importance.
2. A Type I error is rejecting a true null (a false positive, rate $\alpha$); a Type II error is failing to reject a false null (a miss, rate $\beta$); power is $1 - \beta$, the chance of detecting a real effect of a given size.
3. The effect size, the sample size, the spread, and $\alpha$. Detecting an effect half as large needs **four times** the sample.
4. Each test or each look is another chance for a false positive, and the chances add up: for $m$ independent tests the probability of at least one is $1 - (1-\alpha)^m$ (64.2% for 20 tests at 5%). Looking repeatedly at one experiment is the same problem along time.
5. To reach significance, a low-power test needs a large estimate, so the ones that get through are the lucky, large ones; averaged over the significant results the estimate is well above the truth (2.56 times for 15.7% power in Workflow 3).

</details>

---

## 9. Interview Practice

> [!interview]
> Explain a p-value to a product manager, and say what it is not.

<details><summary>What a strong answer covers</summary>

- "If there were really no difference, how often would we see a result at least this far from zero just by chance?" A small number means the data are hard to square with no difference.
- What it is not: not the probability that there is no difference, not the probability the result is a fluke, not the size of the effect. The ASA's 2016 statement lists these.
- Add what you would report instead: the effect, its interval, the sample size and the number of things tested; mention power, and say that "not significant" is not "no effect".

</details>

> [!interview]
> An A/B test has run for two weeks and the p-value is 0.08. A stakeholder wants to extend it until it is significant. How do you respond?

<details><summary>What a strong answer covers</summary>

- Stopping or extending on the p-value is optional stopping; each look is another test, and the false-positive rate grows past 5% (about 14% for five looks, in the lesson's simulation).
- Compare what the test was planned to detect with what it found: the interval of the difference, and whether the minimum worthwhile uplift is in it. If the test reached its planned size, the answer is "not detected at this size", not "wait".
- If a longer test is genuinely needed, replan it with a fixed size (power analysis), or use a sequential design built for repeated looks, and agree the rule before collecting more data.

</details>

> [!interview]
> You tested 15 metrics, and one improved with $p = 0.04$. Would you ship?

<details><summary>What a strong answer covers</summary>

- With 15 tests and no real effects, there is a $1 - 0.95^{15} = 54\%$ chance of at least one $p < 0.05$, so one hit in 15 is unremarkable. Bonferroni's threshold would be 0.0033.
- Ask which metric was the *primary* one, declared before the experiment. If it was the primary, treat it as such; if it was found by looking, treat it as a hypothesis.
- The way forward: replicate it in a new experiment designed for that metric, or control the false discovery rate if many such findings are expected, and in any case report the effect size and the interval.

</details>

---

> [!cheatsheet] Hypothesis Testing, P-Values & Power — Master Cheat Sheet
> ### 1. Core Quantities & Errors
> - **Type I Error ($\alpha$):** Rejecting $H_0$ when $H_0$ is true (false positive).
> - **Type II Error ($\beta$):** Failing to reject $H_0$ when $H_1$ is true (false negative); **Power** $= 1 - \beta$.
> - **Test–CI Duality:** A two-sided test at level $\alpha$ rejects $H_0: \theta = \theta_0$ iff $\theta_0$ lies outside the $(1-\alpha)$ CI.
>
> ### 2. Multiplicity & Peeking
> - **Family-Wise Error Rate (FWER):** $1 - (1 - \alpha)^m$ for $m$ independent null tests.
> - **Bonferroni:** Test each hypothesis at $\alpha / m$ (controls FWER).
> - **Benjamini-Hochberg (FDR):** Sort $p_{(1)} \le \dots \le p_{(m)}$, reject up to largest $k$ with $p_{(k)} \le \frac{k}{m}q$.
>
> ### 3. Experiment Discipline Checklist
> - [ ] Declare primary metric, $\alpha$, target power, and sample size $n$ before launch
> - [ ] Never stop or extend a fixed-horizon test based on intermediate $p$-values
> - [ ] Report effect size + 95% CI alongside any $p$-value

---

### Try It Live (Browser Python)

Run this pure-Python simulation demonstrating (1) the significance filter (Type M exaggeration) in a low-power study and (2) false-positive inflation from 20 tests and from peeking 5 times:

```python
import math
import random
import statistics

random.seed(99)

def z_pvalue(z):
    # Two-sided normal p-value using math.erfc
    return math.erfc(abs(z) / math.sqrt(2.0))

# 1. Significance filter in an underpowered study (true delta=0.2, SE=0.2 -> power ~ 17%)
true_delta, se = 0.2, 0.2
sig_estimates = []
for _ in range(5000):
    est = random.gauss(true_delta, se)
    if z_pvalue(est / se) < 0.05:
        sig_estimates.append(est)

print(f"Power: {len(sig_estimates)/5000:.3f} | True delta: {true_delta} | Mean of 'significant' wins: {statistics.mean(sig_estimates):.3f}")

# 2. Multiple testing: 20 independent null tests at alpha=0.05
fp_multi = sum(
    1 for _ in range(3000)
    if any(z_pvalue(random.gauss(0, 1)) < 0.05 for _ in range(20))
) / 3000
print(f"FWER across 20 null tests: simulated={fp_multi:.3f} | theory={1 - 0.95**20:.3f}")

# 3. Peeking 5 times at equal increments under H0 (cumulative sum of N(0, 1) steps)
peeks = 5
step_n = 20
fp_peek = 0
for _ in range(3000):
    s = 0.0
    for k in range(1, peeks + 1):
        s += sum(random.gauss(0, 1) for _ in range(step_n))
        z = s / math.sqrt(k * step_n)
        if abs(z) > 1.96:
            fp_peek += 1
            break
print(f"Peeking {peeks} times under H0: false-positive rate={fp_peek/3000:.3f} (vs 0.050 fixed)")
```

---

## Interview questions

> [!interview]
> **Explain what a $p$-value is—and what it is NOT—to a non-technical stakeholder.**  
> A $p$-value is the probability of observing a result at least as extreme as yours *assuming there is truly no effect* ($H_0$). It is **not** the probability that $H_0$ is true, **not** the probability that the result was a fluke, and **not** a measure of how large or valuable the effect is. Always pair it with the estimated effect size and its confidence interval.

> [!interview]
> **Why do underpowered studies exaggerate the size of effects they discover?**  
> This is the *significance filter* (Gelman & Carlin's Type M error). When standard error $SE$ is large relative to the true effect $\delta$, an estimate can only clear $| \hat{\delta} / SE | > 1.96$ when random noise happens to push $\hat{\delta}$ far above $\delta$. Consequently, conditional on $p < 0.05$, the reported effect size is systematically inflated.

> [!interview]
> **You ran an A/B test on 20 secondary metrics and found one with $p = 0.03$. Should you ship?**  
> Probably not as a confirmed win. Under $H_0$, testing 20 independent metrics gives $1 - 0.95^{20} \approx 64\%$ chance of at least one $p < 0.05$. Unless that metric was the pre-registered primary endpoint, treat it as exploratory: apply Bonferroni ($\alpha/20 = 0.0025$) or Benjamini-Hochberg FDR, and replicate it in a dedicated follow-up test.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Hypothesis Testing, P-Values & Power Quiz](/practice/quiz/ml-stat-hypothesis-testing-power/).

<details>
<summary><strong>1. If $p = 0.03$, does that mean there is a 3% chance the null hypothesis is true?</strong></summary>

No. $p = 0.03$ is $P(\text{data as extreme} \mid H_0)$, not $P(H_0 \mid \text{data})$. Finding $P(H_0 \mid \text{data})$ requires a prior probability via Bayes' theorem.
</details>

<details>
<summary><strong>2. What is statistical power, and what four quantities determine it?</strong></summary>

Power is $1 - \beta$, the probability of rejecting $H_0$ when a specific alternative effect is true. It is determined by the true effect size, sample size $n$, outcome variance $\sigma^2$, and significance level $\alpha$.
</details>

<details>
<summary><strong>3. If you want to detect an effect half as large with the same power and $\alpha$, how must sample size $n$ change?</strong></summary>

Sample size must increase by a factor of $4$, because $n \propto 1/\delta^2$.
</details>

<details>
<summary><strong>4. Under a true null hypothesis $H_0$ with a continuous test statistic, what is the distribution of $p$-values?</strong></summary>

Uniform on $[0, 1]$—every value between $0$ and $1$ is equally likely, so $P(p \le 0.05 \mid H_0) = 0.05$.
</details>

<details>
<summary><strong>5. How does the Benjamini-Hochberg (FDR) procedure differ from Bonferroni correction?</strong></summary>

Bonferroni controls the Family-Wise Error Rate (probability of *any* false positive) using $\alpha/m$, which is very conservative. Benjamini-Hochberg controls the False Discovery Rate (expected proportion of false positives among rejections) and retains much higher power.
</details>

<details>
<summary><strong>6. Why does checking an A/B test every morning and stopping when $p < 0.05$ break the 5% false-positive guarantee?</strong></summary>

Each intermediate look is another chance for random noise to cross $\pm 1.96\,SE$. Over 5–10 looks, the cumulative Type I error rises from 5% to roughly 14%–19%.
</details>

## Summary

- **$p$-Value Discipline:** A $p$-value assumes $H_0$ is true; it never measures effect importance or the probability that $H_0$ holds.
- **Power Prevents Exaggeration:** Low-power tests both miss real effects and inflate the few significant wins they find.
- **Multiplicity Adds Up:** Uncorrected multiple tests ($1 - (1-\alpha)^m$) and optional stopping manufacture false positives; use Bonferroni/FDR or sequential testing.
- **CI + Effect Size:** Always report the confidence interval alongside $p$ so decisions reflect practical magnitude as well as statistical evidence.

## Further Reading and Sources

- [Wasserstein and Lazar, "The ASA's Statement on p-Values: Context, Process, and Purpose", *The American Statistician* 70(2):129 to 133 (2016)](https://doi.org/10.1080/00031305.2016.1154108) — the six principles summarised in section 3; the record was confirmed through Crossref.
- [Open Science Collaboration, "Estimating the reproducibility of psychological science", *Science* 349(6251):aac4716 (2015)](https://doi.org/10.1126/science.aac4716) — the 100 replications; the figures in section 3 are from its abstract, retrieved through Europe PMC.
- [Patil, Peng and Leek, "What Should Researchers Expect When They Replicate Studies? A Statistical View of Replicability in Psychological Science", *Perspectives on Psychological Science* 11:539 to 544 (2016)](https://doi.org/10.1177/1745691616646366) — the 77% of replication effect sizes within a 95% prediction interval from the original; the record was confirmed through Europe PMC.
- [Multiple comparisons problem (Wikipedia)](https://en.wikipedia.org/wiki/Multiple_comparisons_problem) — the family-wise error rate $1-(1-\alpha)^m$ for independent comparisons, the Bonferroni correction and the false discovery rate.

## Next

Continue to **[Module 05: The Maths of A/B Tests](../05-the-maths-of-a-b-tests/README.md)**, which turns the planning formulas of this module into a whole experiment design: sample size and duration, the metrics that guard against harm, and what to do about many metrics and repeated looks.
