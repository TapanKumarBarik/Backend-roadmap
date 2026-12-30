# Generalized Linear Models and Poisson Regression

## What You Will Learn

- Name the three parts of a generalized linear model (a distribution for the target, a linear predictor, a link function) and say which of them linear regression and logistic regression use.
- Fit a Poisson regression for counts from scratch by iteratively reweighted least squares, and show that it matches statsmodels and scikit-learn to six decimal places.
- Measure what goes wrong when counts are fitted with ordinary least squares, read a Poisson coefficient as a ratio, and handle observation time with an offset.

## Before You Start

- [Ordinary Least Squares and the Normal Equation](../00-ordinary-least-squares-and-normal-equation/README.md) for the fitted line and the residual.
- [Logistic Regression and Odds Ratios](../04-logistic-regression-and-odds-ratios/README.md) for the sigmoid, the log-odds and fitting by maximum likelihood. This lesson generalises that idea.
- [Probability Distributions and Bayes' Theorem](../../02-math-for-machine-learning/06-probability-distributions-and-bayes-theorem/README.md) for what a distribution and its mean and variance are. The Poisson distribution is introduced again here where it is used.
- You need to read short Python programs: lists, `for` loops and functions.
- Nothing from later lessons is needed. [Class weights](../06-handling-class-imbalance-weights-smote-thresholds/README.md) come up once, where a weight stands in for an offset (section 5).

## How to Read This Lesson

| Level | Sections | Reading time | You will be able to |
|---|---|---|---|
| Core | In 60 Seconds, Why This Matters, and sections 1 to 3 | about 11 minutes | Fit a two-group Poisson model by hand, say what a link function does, and show why ordinary least squares is a poor fit for counts |
| Hands-on | 4 to 8, and Practice | about 16 minutes, plus running the programs | Fit a Poisson regression by IRLS and with libraries, use an offset, read the coefficients, and notice overdispersion |
| Advanced | 9 and 10, and the advanced practice | optional, about 4 minutes | Write the Poisson distribution as an exponential-family member, derive the score equations, and see IRLS as Newton's method |

Reading time counts the prose at 210 words a minute (the figure the site uses), with code and its output left out; running the programs and doing the practice takes longer.

## In 60 Seconds

A generalized linear model (GLM) keeps the part of linear regression that is easy to work with, a weighted sum of the columns, and changes two things around it. The target gets the distribution that suits it (a count gets a Poisson, a yes/no gets a Bernoulli), and the weighted sum is turned into the expected value by a **link function** that keeps the answer in a legal range. For counts the link is the logarithm: the model says the expected count is $e^{b_0 + b_1 x_1 + \dots}$, which is never negative, and each unit of a column multiplies the expected count by a fixed ratio.

| Model | Target | Distribution | Link (expected value = ...) |
|---|---|---|---|
| Linear regression | any number | Normal | identity: the sum itself |
| Logistic regression | 0 or 1 | Bernoulli | logit: expected value is the sigmoid of the sum |
| Poisson regression | 0, 1, 2, ... | Poisson | log: expected value is $e^{\text{sum}}$ |

You reach for Poisson regression when the target is a count: visits, errors, claims, requests. The number that tells you it worked is not an R squared but a check of the variance: for 20,190 people in the doctor-visit data of section 3 the variance of the counts was 5 to 9 times their mean, where a Poisson says 1 times, and that is the sign to read section 7.

> [!TIP]
> **The Golden Rule of GLMs:** Choose the distribution from what the target is, the link from the range the expected value must stay in, and then fit the same way every time: find the coefficients that make the observed data most likely. Linear and logistic regression are two members of the family, not two separate ideas.

---

## Why This Matters (Core)

A backend engineer meets counts all day: errors per hour, requests per user, tickets per customer per month. A model of such a count has to satisfy three small conditions. It cannot predict a negative number of errors. A day with 50 errors varies by more than a day with 2. And a customer watched for six months has had more chances to be counted than one watched for a week. Ordinary least squares ignores all three. A GLM with a Poisson distribution and a log link handles them with one change to the model and no change to the idea of fitting.

> **Where the data come from.** Sections 1, 4 and 5 use small tables and simulations constructed for this lesson, labelled as such. The real data are two sets bundled with statsmodels: executions in 17 US states in 1996 (`cpunish`, from Jeff Gill's textbook on generalized linear models) and doctor visits of 20,190 people in the RAND Health Insurance Experiment (`randhie`). Every number below comes from a program run for this lesson.

## 1. Eight Counts and a Ratio (Core)

Eight observations of a count, in two groups (the numbers are constructed for this lesson). Group A is the baseline, x = 0; group B has x = 1.

| Group | x | Counts | Mean |
|:--|:-:|:--|--:|
| A | 0 | 2, 3, 1, 2 | 2.0 |
| B | 1 | 6, 4, 5, 5 | 5.0 |

**Your turn.** Suppose the expected count in a group is $e^{b_0 + b_1 x}$. Using the means, what are $b_0$ and $b_1$? Hint: for the group with $x = 0$ the formula says the expected count is $e^{b_0}$.

<details><summary>Answer</summary>

Group A has $x = 0$, so its expected count is $e^{b_0}$, and it should equal the group mean 2: $b_0 = \ln 2 = 0.6931$. Group B has $x = 1$, so its expected count is $e^{b_0 + b_1} = 5$, hence $e^{b_1} = 5/2 = 2.5$ and $b_1 = \ln 2.5 = 0.9163$. Moving from A to B multiplies the expected count by 2.5.

</details>

With two groups the best coefficients are simply the logarithms of the group means and of their ratio. "Best" means the pair of numbers that makes the eight observed counts most probable if each is drawn from a Poisson distribution with the model's expected count. The program checks that by brute force: it tries every pair of coefficients on a grid and keeps the one with the highest log-likelihood.

```python
"""Two groups of counts, and the model "expected count = exp(b0 + b1 * x)". Standard library only, so it runs in the page.

The eight counts are constructed for this lesson. x = 0 for group A and x = 1 for group B.
"""
from math import exp, lgamma, log

counts = {0: [2, 3, 1, 2], 1: [6, 4, 5, 5]}

for x, ys in counts.items():
    print(f"group {'AB'[x]} (x = {x}): counts {ys}, mean {sum(ys) / len(ys)}")
print(f"ratio of the means: {5 / 2}")


def log_likelihood(b0, b1):
    """Poisson log-likelihood of all eight counts: the sum over rows of  y * eta - exp(eta) - log(y!)  with eta = b0 + b1 * x."""
    total = 0.0
    for x, ys in counts.items():
        eta = b0 + b1 * x
        total += sum(y * eta - exp(eta) - lgamma(y + 1) for y in ys)
    return total


# Brute-force search over a grid of (b0, b1), steps of 0.01, for the pair that makes the observed counts most likely.
best = max(((log_likelihood(i / 100, j / 100), i / 100, j / 100) for i in range(0, 151) for j in range(0, 151)))
print(f"\nbest pair on the grid: b0 = {best[1]}, b1 = {best[2]}, log-likelihood {best[0]:.4f}")
print(f"ln(2) = {log(2):.4f} (the log of group A's mean), ln(5 / 2) = {log(2.5):.4f} (the log of the ratio of the means)")
print(f"model: group A expects exp({best[1]}) = {exp(best[1]):.3f}; group B expects exp({best[1]} + {best[2]}) = {exp(best[1] + best[2]):.3f}")
print(f"exp(b1) = {exp(best[2]):.3f}: one step up in x multiplies the expected count by this")
```

**Observed output (Python 3.13.14, standard library only):**

```text
group A (x = 0): counts [2, 3, 1, 2], mean 2.0
group B (x = 1): counts [6, 4, 5, 5], mean 5.0
ratio of the means: 2.5

best pair on the grid: b0 = 0.69, b1 = 0.92, log-likelihood -12.7764
ln(2) = 0.6931 (the log of group A's mean), ln(5 / 2) = 0.9163 (the log of the ratio of the means)
model: group A expects exp(0.69) = 1.994; group B expects exp(0.69 + 0.92) = 5.003
exp(b1) = 2.509: one step up in x multiplies the expected count by this
```

What to notice:

- **The grid search lands on the logarithms.** The best pair on the grid is $b_0 = 0.69$ and $b_1 = 0.92$, which are $\ln 2$ and $\ln 2.5$ to the grid's step of 0.01.
- **The model's expected counts are the group means** (1.994 and 5.003 for 2 and 5, again to the grid's step).
- **The coefficient is a ratio, not a difference.** $e^{b_1} = 2.5$ means group B is expected to have 2.5 times the count of group A. This is what a log link buys you.

## 2. The Three Parts of a Generalized Linear Model (Core)

**The problem.** Predict a target from columns when the target is not "any real number". A count is a whole number that is at least 0; a yes/no is 0 or 1. A straight line can leave those ranges.

**The numbers.** One weighted sum, $\eta = b_0 + b_1 x_1 + \dots$, called the **linear predictor**, can be any real number. Three rules turn it into an expected value:

| $\eta$ | -3 | -1 | 0 | 1 | 3 |
|:--|--:|--:|--:|--:|--:|
| identity: $\eta$ | -3 | -1 | 0 | 1 | 3 |
| sigmoid: $1/(1+e^{-\eta})$ | 0.047 | 0.269 | 0.500 | 0.731 | 0.953 |
| exp: $e^{\eta}$ | 0.050 | 0.368 | 1.000 | 2.718 | 20.086 |

**The formula.** A GLM says two things:

$$y \sim \text{Distribution}(\mu), \qquad g(\mu) = \eta = b_0 + b_1 x_1 + \dots + b_d x_d$$

| Symbol | Meaning |
|:---:|:---|
| $y$ | the target, drawn from a distribution that fits it (Normal, Bernoulli, Poisson, ...) |
| $\mu$ | the expected value of $y$ for these columns |
| $g$ | the **link function**: it maps the expected value to the linear predictor. Its inverse $g^{-1}$ maps $\eta$ back to $\mu$ |
| $\eta$ | the linear predictor, a weighted sum of the columns with the coefficients $b$ |

Linear regression is $g$ = identity with a Normal; logistic regression is $g$ = logit with a Bernoulli (the sigmoid above is its inverse); Poisson regression is $g$ = log with a Poisson (the exponential is its inverse). The [logistic lesson](../04-logistic-regression-and-odds-ratios/README.md) fitted the same kind of model with a different row of the table.

![Three small charts of the expected value against the linear predictor from minus 4 to 4. Linear regression uses the identity, a straight line that can take any real value. Logistic regression uses the logistic curve, which stays between 0 and 1. Poisson regression uses the exponential, which stays above 0 and grows fast.](images/mean-functions.svg)

*The same linear predictor on the horizontal axis, three different rules to turn it into an expected value.*

**The substitution.** With the coefficients of section 1 ($b_0 = 0.6931$, $b_1 = 0.9163$) and $x = 1$, the linear predictor is $\eta = 1.6094$ and the expected count is $\mu = e^{1.6094} = 5.0$. A Poisson variable with mean 5 takes the value 0 with probability $e^{-5} = 0.0067$ and the value 5 with probability 0.1755.

**What the numbers mean.**

- *Why a log link for counts?* The exponential is never negative, so the model cannot predict a negative count. It also turns a sum into a product: $e^{b_0 + b_1 x} = e^{b_0} \cdot (e^{b_1})^x$, so each unit of $x$ multiplies the expected count by the same ratio.
- *Why not take the log of the counts and use a line?* A count of 0 has no logarithm, and 31.2% of the people in the doctor-visit data below have 0 visits.
- *What is special about the Poisson?* Its variance equals its mean. The program below checks it from the probabilities, and the figure shows that a count with a larger mean also varies more.

```python
"""One linear predictor, three ways to turn it into an expected value, and the Poisson distribution. Standard library only, so it runs in the page."""
from math import exp, factorial

print("eta   identity (linear regression)   logistic (logistic regression)   exp (Poisson regression)")
for eta in (-3, -1, 0, 1, 3):
    print(f"{eta:3d} {eta:20.3f} {1 / (1 + exp(-eta)):30.3f} {exp(eta):26.3f}")

mu = 5.0
pmf = [exp(-mu) * mu ** k / factorial(k) for k in range(0, 80)]
mean = sum(k * p for k, p in enumerate(pmf))
variance = sum((k - mean) ** 2 * p for k, p in enumerate(pmf))
print(f"\nPoisson with mean {mu}: P(0) = {pmf[0]:.4f}, P(5) = {pmf[5]:.4f}, P(10) = {pmf[10]:.4f}")
print(f"mean computed from the probabilities {mean:.4f}, variance {variance:.4f}: for a Poisson variable the two are equal")
```

**Observed output (Python 3.13.14, standard library only):**

```text
eta   identity (linear regression)   logistic (logistic regression)   exp (Poisson regression)
 -3               -3.000                          0.047                      0.050
 -1               -1.000                          0.269                      0.368
  0                0.000                          0.500                      1.000
  1                1.000                          0.731                      2.718
  3                3.000                          0.953                     20.086

Poisson with mean 5.0: P(0) = 0.0067, P(5) = 0.1755, P(10) = 0.0181
mean computed from the probabilities 5.0000, variance 5.0000: for a Poisson variable the two are equal
```

![Probability of each count from 0 to 33 for a Poisson variable with mean 1, mean 5 and mean 15. The curves get lower and wider as the mean grows; the standard deviation is the square root of the mean: 1.00, 2.24 and 3.87.](images/poisson-pmf.svg)

*Three Poisson distributions. The wider one has the bigger mean: spread follows level.*

What to notice:

- **The identity column leaves any range; the others do not.** The sigmoid stays between 0 and 1 and the exponential stays positive, which is why they are the usual links for probabilities and for counts.
- **For a Poisson with mean 5 the computed mean and variance are both 5.0000.** Spread that grows with the level is built into the model.

## 3. Why Not Ordinary Least Squares on Counts? (Core)

Two things go wrong, and both can be measured.

**Negative predictions.** Executions in 17 US states in 1996 (the `cpunish` data) against six state-level columns: income, poverty, share of black residents, violent-crime rate, region and share with a college degree. Fit once with ordinary least squares and once with a Poisson model.

```python
"""Ordinary least squares on counts: executions in 17 US states, 1996 (the cpunish data bundled with statsmodels), against a Poisson model."""
import sys
import numpy as np
import pandas as pd
import statsmodels
import statsmodels.api as sm
import statsmodels.datasets as datasets

print("python", sys.version.split()[0], " numpy", np.__version__, " pandas", pd.__version__, " statsmodels", statsmodels.__version__)
data = datasets.cpunish.load_pandas().data
y = data["EXECUTIONS"]
X = sm.add_constant(data[["INCOME", "PERPOVERTY", "PERBLACK", "VC100k96", "SOUTH", "DEGREE"]])
print(f"{len(y)} states, executions from {y.min():.0f} to {y.max():.0f}, mean {y.mean():.2f}\n")

ols = sm.OLS(y, X).fit()
poisson = sm.GLM(y, X, family=sm.families.Poisson()).fit()
frame = pd.DataFrame({"actual": y, "OLS prediction": ols.fittedvalues, "Poisson prediction": poisson.fittedvalues})
print("OLS predicts a negative number of executions for", int((frame["OLS prediction"] < 0).sum()), "of the 17 states; the Poisson model for", int((frame["Poisson prediction"] < 0).sum()))
print(f"smallest OLS prediction {frame['OLS prediction'].min():.2f}, smallest Poisson prediction {frame['Poisson prediction'].min():.2f}\n")
print("the states where OLS goes below zero, and the three states with the most executions:")
shown = frame[(frame["OLS prediction"] < 0) | (frame["actual"] >= 6)]
print(shown.round(2).to_string())
```

**Observed output (Python 3.13.14, NumPy 2.6.0, pandas 3.1.2, statsmodels 0.15.0):**

```text
python 3.13.14  numpy 2.6.0  pandas 3.1.2  statsmodels 0.15.0
17 states, executions from 1 to 37, mean 4.35

OLS predicts a negative number of executions for 3 of the 17 states; the Poisson model for 0
smallest OLS prediction -5.82, smallest Poisson prediction 0.53

the states where OLS goes below zero, and the three states with the most executions:
    actual  OLS prediction  Poisson prediction
0     37.0           26.06               34.70
1      9.0           10.36                8.79
2      6.0            0.17                1.30
13     1.0           -3.03                0.80
14     1.0           -2.60                1.01
15     1.0           -5.82                0.53
```

![A scatter of predicted against actual executions for 17 US states. Circles are from a Poisson model and all stay above zero, the smallest being 0.53. Squares are from ordinary least squares, and three of them fall below zero, down to minus 5.82, in a shaded band marked as impossible for a count. A dashed diagonal marks a perfect prediction.](images/negative-predictions.svg)

*Three states get a negative number of executions from the straight line. The Poisson model cannot.*

What to notice:

- **OLS predicts a negative count for 3 of 17 states,** as low as -5.82, for states whose actual count was 1. The Poisson model's smallest prediction is 0.53.
- **The state with the most executions:** actual 37, OLS 26.06, Poisson 34.70.
- **With 17 states this is a demonstration, not a ranking of the two models.**

**Spread that grows with the level.** OLS assumes that the errors have the same spread everywhere. For counts the spread grows with the mean. The program below uses the 20,190 people of the RAND Health Insurance Experiment (visits to a doctor), groups them in ten equal groups by the predicted mean, and compares the mean and the variance of the observed counts in each group.

```python
"""Does the spread of a count depend on its mean? 20,190 people of the RAND Health Insurance Experiment (randhie, bundled with statsmodels): doctor visits."""
import sys
import numpy as np
import pandas as pd
import statsmodels
import statsmodels.api as sm
import statsmodels.datasets as datasets

print("python", sys.version.split()[0], " numpy", np.__version__, " pandas", pd.__version__, " statsmodels", statsmodels.__version__)
data = datasets.randhie.load_pandas().data
columns = ["lncoins", "idp", "physlm", "disea", "hlthg", "hlthf", "hlthp"]
X, y = sm.add_constant(data[columns]), data["mdvis"]
print(f"{len(y)} people, outpatient doctor visits (mdvis): mean {y.mean():.3f}, variance {y.var():.3f}, {np.mean(y == 0):.1%} are zero, largest {y.max()}\n")

ols = sm.OLS(y, X).fit()
poisson = sm.GLM(y, X, family=sm.families.Poisson()).fit()
print(f"OLS: smallest prediction {ols.fittedvalues.min():.2f}, negative predictions {int((ols.fittedvalues < 0).sum())}")
thirds = pd.qcut(ols.fittedvalues, 3, labels=["low", "middle", "high"])
spread = ols.resid.groupby(thirds, observed=True).std()
print("OLS residual standard deviation by third of the fitted values: " + "  ".join(f"{k} {v:.2f}" for k, v in spread.items()) + f"   (high / low = {spread['high'] / spread['low']:.2f})")

print("\npeople grouped in ten equal groups by the Poisson model's predicted mean:")
groups = pd.qcut(poisson.fittedvalues, 10, labels=False)
table = pd.DataFrame({"predicted mean": poisson.fittedvalues, "visits": y}).groupby(groups).agg(
    predicted_mean=("predicted mean", "mean"), observed_mean=("visits", "mean"), observed_variance=("visits", "var"))
table["variance / mean"] = table["observed_variance"] / table["observed_mean"]
table.index.name = "decile"
print(table.round(2).to_string())
```

**Observed output (Python 3.13.14, NumPy 2.6.0, pandas 3.1.2, statsmodels 0.15.0):**

```text
python 3.13.14  numpy 2.6.0  pandas 3.1.2  statsmodels 0.15.0
20190 people, outpatient doctor visits (mdvis): mean 2.860, variance 20.289, 31.2% are zero, largest 77

OLS: smallest prediction 0.11, negative predictions 0
OLS residual standard deviation by third of the fitted values: low 3.54  middle 3.96  high 5.41   (high / low = 1.53)

people grouped in ten equal groups by the Poisson model's predicted mean:
        predicted_mean  observed_mean  observed_variance  variance / mean
decile                                                                   
0                 1.71           1.64               9.72             5.93
1                 2.01           2.11              14.60             6.93
2                 2.24           1.92              10.65             5.55
3                 2.37           2.21              12.24             5.53
4                 2.49           2.53              15.68             6.20
5                 2.68           2.83              17.00             6.01
6                 2.97           2.74              17.87             6.51
7                 3.18           3.30              16.29             4.94
8                 3.55           3.91              25.36             6.48
9                 5.53           5.55              52.67             9.49
```

![A scatter of the variance of the number of doctor visits against its mean, for ten groups of people ordered by predicted visits. The dashed line is where variance equals mean, which a Poisson distribution would give. The ten points sit far above it, from a variance of 9.7 at a mean of 1.6 to 52.7 at a mean of 5.6, and rise with the mean.](images/variance-vs-mean.svg)

*In every group the variance of the count is many times its mean, and it rises with the mean.*

What to notice:

- **The variance of the visits rises from 9.72 in the lowest group to 52.67 in the highest,** while the mean rises from 1.64 to 5.55. That is a funnel in the sense of the [residual lesson](../02-residual-diagnostics-multicollinearity-and-prediction-intervals/README.md): the error is larger where the level is larger.
- **The OLS residual standard deviation grows 1.53 times** from the low to the high third of fitted values (3.54, 3.96, 5.41).
- **The variance is 5 to 9 times the mean in every group,** where the Poisson distribution says 1 times. This is overdispersion, and section 7 looks at it. It does not argue for OLS: the spread still rises with the mean, which is what the log link and the Poisson variance model.
- **OLS did not go negative here.** On these 20,190 people its smallest prediction is 0.11. The negative predictions of the first example come from small counts and few rows, and section 6 shows how close the two models are on this data.

## 4. Fitting a Poisson Regression by IRLS (Hands-on)

There is no closed formula for the coefficients, as there was for ordinary least squares. The standard way to get them is **iteratively reweighted least squares** (IRLS): turn the problem into a weighted least-squares problem, solve it, and repeat with updated weights until the coefficients stop moving. One round has four steps.

| Step | What it computes |
|:--|:--|
| 1 | the expected counts from the current coefficients: $\mu_i = e^{\eta_i}$, $\eta_i = x_i^\top b$ |
| 2 | the working response: $z_i = \eta_i + (y_i - \mu_i)/\mu_i$ |
| 3 | the weights: $w_i = \mu_i$ |
| 4 | new coefficients by weighted least squares: $b = (X^\top W X)^{-1} X^\top W z$ |

| Symbol | Meaning |
|:---:|:---|
| $y_i$ | the observed count of row $i$ |
| $\mu_i$, $\eta_i$ | the expected count and the linear predictor of row $i$ under the current coefficients |
| $z_i$ | the working response: the linear predictor corrected by the relative error of the count |
| $w_i$ | the weight: rows with a larger expected count carry more information, since a Poisson count with a big mean has a small relative error |
| $W$ | the diagonal matrix of the weights |

The program fits a line to six constructed points (counts that grow by about the same factor each step), using only the standard library, and prints every round.

```python
"""Poisson regression fitted by iteratively reweighted least squares (IRLS) on six points. Standard library only, so it runs in the page.

The table is constructed for this lesson: counts that grow by about the same factor each step.
Each round: (1) from the current fit compute the expected counts mu = exp(eta); (2) build the "working response" z = eta + (y - mu) / mu;
(3) solve an ordinary weighted least-squares problem of z on x with weights mu; (4) repeat until the coefficients stop changing.
"""
from math import exp, log

x = [1, 2, 3, 4, 5, 6]
y = [1, 1, 2, 4, 6, 11]


def deviance(mu):
    """Twice the gap between the log-likelihood of a perfect fit and of this fit (y log(y / mu) is 0 when y = 0)."""
    return 2 * sum((yi * log(yi / mi) if yi > 0 else 0.0) - (yi - mi) for yi, mi in zip(y, mu))


def weighted_line(x, z, w):
    """Weighted least squares for z = b0 + b1 * x, from the 2 x 2 normal equations."""
    sw = sum(w)
    mx = sum(wi * xi for wi, xi in zip(w, x)) / sw
    mz = sum(wi * zi for wi, zi in zip(w, z)) / sw
    b1 = sum(wi * (xi - mx) * (zi - mz) for wi, xi, zi in zip(w, x, z)) / sum(wi * (xi - mx) ** 2 for wi, xi in zip(w, x))
    return mz - b1 * mx, b1


mu = [yi + 0.5 for yi in y]            # a starting guess for the expected counts
eta = [log(m) for m in mu]
print("round    b0        b1      deviance")
b0 = b1 = 0.0
for step in range(1, 21):
    z = [e + (yi - m) / m for e, yi, m in zip(eta, y, mu)]       # working response
    old = (b0, b1)
    b0, b1 = weighted_line(x, z, mu)                              # weights are the current expected counts
    eta = [b0 + b1 * xi for xi in x]
    mu = [exp(e) for e in eta]
    print(f"{step:5d} {b0:8.4f} {b1:9.4f} {deviance(mu):10.4f}")
    if abs(b0 - old[0]) + abs(b1 - old[1]) < 1e-9:
        break

print(f"\nfitted: expected count = exp({b0:.4f} + {b1:.4f} x); each step up in x multiplies it by exp({b1:.4f}) = {exp(b1):.3f}")
print("x   y   expected count")
for xi, yi, mi in zip(x, y, mu):
    print(f"{xi}  {yi:2d}   {mi:8.3f}")
print(f"\nsum of the counts {sum(y)}, sum of the expected counts {sum(mu):.4f}")
```

**Observed output (Python 3.13.14, standard library only):**

```text
round    b0        b1      deviance
    1  -0.7239    0.5156     0.2220
    2  -0.8310    0.5351     0.1988
    3  -0.8342    0.5357     0.1988
    4  -0.8342    0.5357     0.1988
    5  -0.8342    0.5357     0.1988

fitted: expected count = exp(-0.8342 + 0.5357 x); each step up in x multiplies it by exp(0.5357) = 1.709
x   y   expected count
1   1      0.742
2   1      1.268
3   2      2.166
4   4      3.700
5   6      6.322
6  11     10.802

sum of the counts 25, sum of the expected counts 25.0000
```

What to notice:

- **Three rounds are enough:** the coefficients are -0.8310 and 0.5351 after round 2, -0.8342 and 0.5357 from round 3 on, and the deviance (twice the gap to a perfect fit, section 10) settles at 0.1988.
- **The fitted model says each step up in x multiplies the expected count by 1.709.** Read back as a table: the expected counts 0.742, 1.268, 2.166, 3.700, 6.322 and 10.802 follow the observed counts 1, 1, 2, 4, 6, 11.
- **The sum of the expected counts is 25.0000, equal to the sum of the observed counts.** That is not a coincidence: it is one of the equations the fit solves (section 10).

**Try it.** *Predict:* if the last count were 20 instead of 11, would the factor per step be larger or smaller than 1.709, and would the sum of expected counts still equal the sum of the counts? *Run:* change the last element of `y` and press Run. *Explain:* what does your answer say about which rows matter most for the fit?

<details><summary>Answer</summary>

With a last count of 20 the factor per step rises from 1.709 to 2.077 (the coefficients become -1.5030 and 0.7308), and the two sums are equal again: 34 observed and 34.0000 expected. The equation that forces them equal holds for every data set with an intercept. The last row has the largest expected count, hence the largest weight, so it moves the fit most.

</details>

**The same, on real data and against the libraries.** The program below writes IRLS with NumPy for several columns, runs it on the 20,190 doctor-visit records, and compares the coefficients with statsmodels' `GLM` and with scikit-learn's `PoissonRegressor`. Note that `PoissonRegressor` penalises the coefficients by default (`alpha=1.0`); `alpha=0` switches the penalty off.

```python
"""Poisson regression by IRLS on the doctor-visit data (20,190 people), written from scratch with NumPy and compared with statsmodels and scikit-learn."""
import sys
import numpy as np
import pandas as pd
import sklearn
import statsmodels
import statsmodels.api as sm
import statsmodels.datasets as datasets
from sklearn.linear_model import PoissonRegressor

print("python", sys.version.split()[0], " numpy", np.__version__, " scikit-learn", sklearn.__version__, " statsmodels", statsmodels.__version__)
data = datasets.randhie.load_pandas().data
columns = ["lncoins", "idp", "physlm", "disea", "hlthg", "hlthf", "hlthp"]
X = np.column_stack([np.ones(len(data)), data[columns].to_numpy()])
y = data["mdvis"].to_numpy(dtype=float)


def deviance(y, mu):
    return 2 * np.sum(np.where(y > 0, y * np.log(np.where(y > 0, y, 1) / mu), 0.0) - (y - mu))


def irls(X, y, rounds=25, tol=1e-10):
    mu = y + 0.5                                   # starting guess
    eta = np.log(mu)
    beta = np.zeros(X.shape[1])
    history = []
    for _ in range(rounds):
        z = eta + (y - mu) / mu                    # working response
        W = mu                                     # weights
        beta_new = np.linalg.solve(X.T @ (W[:, None] * X), X.T @ (W * z))
        eta = X @ beta_new
        mu = np.exp(eta)
        history.append(deviance(y, mu))
        if np.max(np.abs(beta_new - beta)) < tol:
            beta = beta_new
            break
        beta = beta_new
    return beta, history


beta, history = irls(X, y)
print(f"\nIRLS converged in {len(history)} rounds; deviance after each round:")
print("  " + "  ".join(f"{d:.3f}" for d in history))

fit_sm = sm.GLM(y, X, family=sm.families.Poisson()).fit()
fit_sk = PoissonRegressor(alpha=0, max_iter=1000, tol=1e-10).fit(data[columns].to_numpy(), y)
fit_sk_default = PoissonRegressor(max_iter=1000).fit(data[columns].to_numpy(), y)
sk_beta = np.concatenate([[fit_sk.intercept_], fit_sk.coef_])
sk_default = np.concatenate([[fit_sk_default.intercept_], fit_sk_default.coef_])

table = pd.DataFrame({"IRLS (ours)": beta, "statsmodels GLM": fit_sm.params, "sklearn alpha=0": sk_beta, "sklearn default alpha=1": sk_default}, index=["const"] + columns)
print("\ncoefficients (on the log scale):")
print(table.round(5).to_string())
print(f"\nlargest absolute difference, ours against statsmodels: {np.max(np.abs(beta - fit_sm.params)):.2e}")
print(f"largest absolute difference, ours against sklearn with alpha=0: {np.max(np.abs(beta - sk_beta)):.2e}")
print(f"largest absolute difference, ours against sklearn with its default alpha=1: {np.max(np.abs(beta - sk_default)):.4f}")
print(f"deviance: ours {deviance(y, np.exp(X @ beta)):.3f}, statsmodels {fit_sm.deviance:.3f}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0, statsmodels 0.15.0):**

```text
python 3.13.14  numpy 2.6.0  scikit-learn 1.10.0  statsmodels 0.15.0

IRLS converged in 7 rounds; deviance after each round:
  102975.404  85365.743  84572.481  84569.714  84569.714  84569.714  84569.714

coefficients (on the log scale):
         IRLS (ours)  statsmodels GLM  sklearn alpha=0  sklearn default alpha=1
const        0.76382          0.76382          0.76382                  0.68194
lncoins     -0.07118         -0.07118         -0.07118                 -0.05842
idp         -0.26482         -0.26482         -0.26482                 -0.08744
physlm       0.26043          0.26043          0.26043                  0.07313
disea        0.03467          0.03467          0.03467                  0.03925
hlthg       -0.01398         -0.01398         -0.01398                 -0.01292
hlthf        0.04798          0.04798          0.04798                  0.01488
hlthp        0.21840          0.21840          0.21840                  0.01924

largest absolute difference, ours against statsmodels: 5.87e-13
largest absolute difference, ours against sklearn with alpha=0: 1.11e-07
largest absolute difference, ours against sklearn with its default alpha=1: 0.1992
deviance: ours 84569.714, statsmodels 84569.714
```

What to notice:

- **Our IRLS agrees with statsmodels to 6e-13 and with scikit-learn (`alpha=0`) to 1e-7,** and the deviances are the same to three decimals (84,569.714).
- **Seven rounds,** and most of the progress is made in the first three: the deviance goes 102,975, 85,366, 84,572, 84,570.
- **scikit-learn's default is a different model.** With `alpha=1.0` the coefficient of `hlthp` is 0.019 instead of 0.218 and `idp` is -0.087 instead of -0.265: the penalty shrinks them, and the largest difference from the unpenalised fit is 0.1992. The penalty is the same idea as [ridge regression](../03-regularization-ridge-lasso-and-elasticnet/README.md); it is wanted when there are many columns or few rows, and a surprise when you expected the plain GLM.

## 5. Exposure and Offset: Counting Over Different Amounts of Time (Hands-on)

A count depends on how long, or how many, you watched. A customer observed for 2 years has twice the chance of a claim of one observed for 1 year. The fix is to model the **rate** (events per unit of exposure) and let the expected count be the rate times the exposure:

$$\mu_i = \text{exposure}_i \cdot e^{x_i^\top b} \quad\Longleftrightarrow\quad \ln \mu_i = \ln(\text{exposure}_i) + x_i^\top b.$$

The term $\ln(\text{exposure}_i)$ is added to the linear predictor with its coefficient fixed at 1. That term is called an **offset**: a column of the model that is not fitted but taken as given. statsmodels accepts it as `offset=` (the log is yours to take) or `exposure=` (the log is taken for you), and says that `exposure` is only valid with the log link.

The program shows why it matters. It is a simulation constructed for this lesson, with a fixed seed: 5,000 policies, two groups, the second with a true claim rate 1.8 times the first, but observed for only half as long on average (the newer policies). It fits four ways.

```python
"""Counts depend on how long you looked. Exposure and the offset, on simulated data (constructed for this lesson, fixed seed).

5,000 policies. Group x = 1 has a true claim rate 1.8 times that of group x = 0, but its policies are newer, so they were observed for less time.
Each count is Poisson with mean (rate * exposure). Four ways to fit it, and the rate ratio each one reports (the truth is 1.8).
"""
import sys
import numpy as np
import sklearn
import statsmodels
import statsmodels.api as sm
from sklearn.linear_model import PoissonRegressor

print("python", sys.version.split()[0], " numpy", np.__version__, " scikit-learn", sklearn.__version__, " statsmodels", statsmodels.__version__)
rng = np.random.default_rng(0)
n = 5000
x = rng.integers(0, 2, n)
exposure = np.where(x == 1, rng.uniform(0.05, 0.95, n), rng.uniform(0.5, 1.5, n))   # years observed; shorter for x = 1
rate = 0.2 * np.where(x == 1, 1.8, 1.0)                                              # claims per policy-year
y = rng.poisson(rate * exposure)
print(f"mean exposure: {exposure[x == 0].mean():.2f} years for x = 0, {exposure[x == 1].mean():.2f} years for x = 1")
print(f"mean count per policy: {y[x == 0].mean():.3f} for x = 0, {y[x == 1].mean():.3f} for x = 1; true rates per year 0.200 and 0.360\n")

X = sm.add_constant(x.astype(float))
naive = sm.GLM(y, X, family=sm.families.Poisson()).fit()
offset = sm.GLM(y, X, family=sm.families.Poisson(), offset=np.log(exposure)).fit()
as_exposure = sm.GLM(y, X, family=sm.families.Poisson(), exposure=exposure).fit()
weighted = PoissonRegressor(alpha=0, tol=1e-10, max_iter=1000).fit(x.reshape(-1, 1), y / exposure, sample_weight=exposure)

print("method                                            rate ratio exp(b1)   baseline rate exp(b0)")
print(f"{'1. counts, exposure ignored':48s} {np.exp(naive.params[1]):12.3f} {np.exp(naive.params[0]):20.3f}")
print(f"{'2. counts, offset = log(exposure)':48s} {np.exp(offset.params[1]):12.3f} {np.exp(offset.params[0]):20.3f}")
print(f"{'3. counts, exposure=exposure in statsmodels':48s} {np.exp(as_exposure.params[1]):12.3f} {np.exp(as_exposure.params[0]):20.3f}")
print(f"{'4. sklearn: y / exposure, sample_weight=exposure':48s} {np.exp(weighted.coef_[0]):12.3f} {np.exp(weighted.intercept_):20.3f}")
print(f"\nlargest coefficient difference between methods 2 and 4: {max(abs(offset.params[1] - weighted.coef_[0]), abs(offset.params[0] - weighted.intercept_)):.2e}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0, statsmodels 0.15.0):**

```text
python 3.13.14  numpy 2.6.0  scikit-learn 1.10.0  statsmodels 0.15.0
mean exposure: 1.01 years for x = 0, 0.50 years for x = 1
mean count per policy: 0.206 for x = 0, 0.177 for x = 1; true rates per year 0.200 and 0.360

method                                            rate ratio exp(b1)   baseline rate exp(b0)
1. counts, exposure ignored                             0.860                0.206
2. counts, offset = log(exposure)                       1.722                0.204
3. counts, exposure=exposure in statsmodels             1.722                0.204
4. sklearn: y / exposure, sample_weight=exposure        1.722                0.204

largest coefficient difference between methods 2 and 4: 6.93e-10
```

What to notice:

- **Ignoring exposure reverses the answer.** Counts per policy are 0.206 for group 0 and 0.177 for group 1, so the naive fit reports a rate ratio of 0.860: the riskier group looks safer, because it was observed for 0.50 years against 1.01.
- **The offset recovers it.** With `offset=np.log(exposure)` the rate ratio is 1.722, against the true 1.8 (the difference is the noise of about a thousand claims), and the baseline rate is 0.204 per year, against the true 0.200.
- **`exposure=` and the offset are the same thing,** to three decimals.
- **scikit-learn has no offset argument,** but the same model can be fitted as the rate `y / exposure` with `sample_weight=exposure`. Method 4 gives the same coefficients as method 2, to 7e-10. This is a weight doing the work of an offset, not a general substitute: the identity holds for the Poisson with a log link, as checked here, and you should check it again for anything else. ([Class weights](../06-handling-class-imbalance-weights-smote-thresholds/README.md) are the other common use of `sample_weight`.)

## 6. Reading Coefficients and Scoring the Fit (Hands-on)

With the log link, the exponential of a coefficient is the ratio by which one unit of that column multiplies the expected count, when the other columns stay the same. The program fits the full doctor-visit data, prints those ratios with 95% intervals, then fits on a random half of the people and scores the other half with the Poisson deviance (the natural score for this model, lower is better), comparing the Poisson model with OLS and with always answering the training mean.

```python
"""Reading a Poisson fit on the doctor-visit data, and scoring it on people it was not fitted on (20,190 people, random half split)."""
import sys
import numpy as np
import pandas as pd
import sklearn
import statsmodels
import statsmodels.api as sm
import statsmodels.datasets as datasets
from sklearn.metrics import mean_poisson_deviance
from sklearn.model_selection import train_test_split

print("python", sys.version.split()[0], " numpy", np.__version__, " pandas", pd.__version__, " scikit-learn", sklearn.__version__, " statsmodels", statsmodels.__version__)
data = datasets.randhie.load_pandas().data
columns = ["lncoins", "idp", "physlm", "disea", "hlthg", "hlthf", "hlthp"]
X, y = sm.add_constant(data[columns]), data["mdvis"]

full = sm.GLM(y, X, family=sm.families.Poisson()).fit()
ci = np.exp(full.conf_int())
print("\nfitted on all people: what one unit of each column does to the expected number of visits (a ratio, with a 95% interval)")
print("column     coefficient   exp(coefficient)   95% interval of the ratio")
for name in full.params.index:
    if name != "const":
        print(f"{name:8s} {full.params[name]:12.4f} {np.exp(full.params[name]):18.3f}   [{ci.loc[name, 0]:.3f}, {ci.loc[name, 1]:.3f}]")
print(f"exp(const) = {np.exp(full.params['const']):.3f}: expected visits for a person with every column at 0")

X_a, X_b, y_a, y_b = train_test_split(X, y, test_size=0.5, random_state=0)
poisson = sm.GLM(y_a, X_a, family=sm.families.Poisson()).fit()
ols = sm.OLS(y_a, X_a).fit()
p_poisson, p_ols = poisson.predict(X_b), ols.predict(X_b)
p_const = np.full(len(y_b), y_a.mean())
floor = 1e-3                                         # the deviance needs a positive prediction; floor the OLS predictions to allow it
print(f"\nheld-out people: {len(y_b)}; OLS predictions below {floor}: {int((p_ols < floor).sum())}")
print("model                         mean Poisson deviance on held-out people (lower is better)   mean absolute error")
for name, p in (("always the training mean", p_const), ("OLS (floored)", np.maximum(p_ols, floor)), ("Poisson regression", p_poisson)):
    print(f"{name:28s} {mean_poisson_deviance(y_b, p):52.4f} {np.mean(np.abs(y_b - p)):21.4f}")

print("\nheld-out people in ten groups by predicted mean: observed mean visits against the mean prediction")
groups = pd.qcut(p_poisson, 10, labels=False)
rows = pd.DataFrame({"observed": y_b.to_numpy(), "Poisson": p_poisson.to_numpy(), "OLS": p_ols.to_numpy()}).groupby(groups.to_numpy()).mean()
print(rows.round(2).T.to_string())
```

**Observed output (Python 3.13.14, NumPy 2.6.0, pandas 3.1.2, scikit-learn 1.10.0, statsmodels 0.15.0):**

```text
python 3.13.14  numpy 2.6.0  pandas 3.1.2  scikit-learn 1.10.0  statsmodels 0.15.0

fitted on all people: what one unit of each column does to the expected number of visits (a ratio, with a 95% interval)
column     coefficient   exp(coefficient)   95% interval of the ratio
lncoins       -0.0712              0.931   [0.927, 0.935]
idp           -0.2648              0.767   [0.752, 0.783]
physlm         0.2604              1.297   [1.267, 1.329]
disea          0.0347              1.035   [1.034, 1.036]
hlthg         -0.0140              0.986   [0.968, 1.004]
hlthf          0.0480              1.049   [1.018, 1.081]
hlthp          0.2184              1.244   [1.182, 1.310]
exp(const) = 2.146: expected visits for a person with every column at 0

held-out people: 10095; OLS predictions below 0.001: 0
model                         mean Poisson deviance on held-out people (lower is better)   mean absolute error
always the training mean                                                   4.4743                2.7152
OLS (floored)                                                              4.1248                2.5832
Poisson regression                                                         4.1092                2.5849

held-out people in ten groups by predicted mean: observed mean visits against the mean prediction
             0     1     2     3     4     5     6     7     8     9
observed  1.49  2.07  2.10  2.04  2.46  2.94  2.88  3.21  3.73  5.31
Poisson   1.75  2.05  2.27  2.39  2.50  2.70  3.01  3.22  3.58  5.62
OLS       1.35  1.88  2.25  2.41  2.58  2.83  3.16  3.42  3.81  5.47
```

What to notice:

- **Each coefficient is a ratio.** Each extra chronic disease (`disea`) multiplies the expected number of visits by 1.035 (interval 1.034 to 1.036), a physical limitation by 1.297, poor self-rated health by 1.244, and an individual deductible plan (`idp`) by 0.767: expected visits are 23% lower than for the other plans in the data, with the other columns equal. These are associations in these data, not proof of what would happen if one column were changed.
- **One interval contains 1.** For `hlthg` (good health, against the omitted category excellent) the ratio is 0.986 with the interval 0.968 to 1.004: the data do not separate it from no effect. The intervals here come from the Poisson model, which section 7 shows to be too narrow for these data.
- **On held-out people the Poisson model is best, but not by much.** Mean Poisson deviance: 4.4743 for the training mean, 4.1248 for OLS (with predictions floored at 0.001, which was never needed), 4.1092 for Poisson regression. The mean absolute error is 2.5832 for OLS and 2.5849 for Poisson: OLS is slightly better on that score. Here, with every OLS prediction positive and counts around 3, the two predict nearly the same numbers.
- **Neither is calibrated at the bottom.** In the lowest tenth of predictions people made on average 1.49 visits; the Poisson model said 1.75 and OLS 1.35.
- **So why use the GLM here?** The coefficients are ratios with a meaning, the predictions cannot go below zero for any new row, and the interval and deviance machinery is built for counts. Where counts are small (the 17 states) the gain is also in the predictions.

## 7. When the Variance Is Too Big: Overdispersion (Hands-on)

Section 3 found the variance of the visits to be 5 to 9 times the mean. A Poisson model says the ratio is 1, so its standard errors are too small. The usual summary is the **Pearson chi-squared divided by the degrees of freedom**: about 1 when the Poisson variance holds, larger when it does not. The program computes it, then compares three ways to get honest standard errors (rescaling by the square root of that ratio, a robust "sandwich" estimate, and a negative binomial model, whose variance is $\mu + \alpha\mu^2$ in statsmodels' default form) and shows how the AIC compares.

```python
"""When the variance is larger than the mean (overdispersion): what it does to a Poisson fit of the doctor-visit data, and one alternative that was checked."""
import sys
import warnings
import numpy as np
import pandas as pd
import statsmodels
import statsmodels.api as sm
import statsmodels.datasets as datasets

print("python", sys.version.split()[0], " numpy", np.__version__, " pandas", pd.__version__, " statsmodels", statsmodels.__version__)
data = datasets.randhie.load_pandas().data
columns = ["lncoins", "idp", "physlm", "disea", "hlthg", "hlthf", "hlthp"]
X, y = sm.add_constant(data[columns]), data["mdvis"]

poisson = sm.GLM(y, X, family=sm.families.Poisson()).fit()
dispersion = poisson.pearson_chi2 / poisson.df_resid
print(f"Pearson chi-squared / degrees of freedom = {dispersion:.3f}  (about 1 if the Poisson variance = mean holds); sqrt = {np.sqrt(dispersion):.3f}")
scaled = sm.GLM(y, X, family=sm.families.Poisson()).fit(scale="X2")
robust = sm.GLM(y, X, family=sm.families.Poisson()).fit(cov_type="HC0")
with warnings.catch_warnings():
    warnings.simplefilter("ignore")
    negbin = sm.NegativeBinomial(y, X).fit(disp=0, method="bfgs", maxiter=2000, start_params=np.append(poisson.params.to_numpy(), 1.0))
print(f"negative binomial fit converged: {negbin.mle_retvals['converged']}")

table = pd.DataFrame({
    "coefficient (Poisson)": poisson.params, "SE Poisson": poisson.bse, "SE scaled by sqrt(dispersion)": scaled.bse, "SE robust (HC0)": robust.bse,
    "coefficient (neg. binomial)": negbin.params[:-1], "SE neg. binomial": negbin.bse[:-1]})
print("\n" + table.round(4).to_string())
print(f"\nSE of the disea coefficient: Poisson {poisson.bse['disea']:.4f}, scaled {scaled.bse['disea']:.4f} (ratio {scaled.bse['disea'] / poisson.bse['disea']:.2f}), robust {robust.bse['disea']:.4f}")
print(f"negative binomial dispersion parameter alpha = {negbin.params.iloc[-1]:.3f}")
print(f"AIC: Poisson {poisson.aic:.0f}, negative binomial {negbin.aic:.0f} (lower is better)")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, pandas 3.1.2, statsmodels 0.15.0):**

```text
python 3.13.14  numpy 2.6.0  pandas 3.1.2  statsmodels 0.15.0
Pearson chi-squared / degrees of freedom = 6.319  (about 1 if the Poisson variance = mean holds); sqrt = 2.514
negative binomial fit converged: True

         coefficient (Poisson)  SE Poisson  SE scaled by sqrt(dispersion)  SE robust (HC0)  coefficient (neg. binomial)  SE neg. binomial
const                   0.7638      0.0095                         0.0239           0.0246                       0.7201            0.0213
lncoins                -0.0712      0.0022                         0.0056           0.0058                      -0.0705            0.0047
idp                    -0.2648      0.0102                         0.0257           0.0268                      -0.2475            0.0215
physlm                  0.2604      0.0122                         0.0307           0.0330                       0.2619            0.0301
disea                   0.0347      0.0006                         0.0014           0.0016                       0.0388            0.0015
hlthg                  -0.0140      0.0092                         0.0232           0.0225                      -0.0401            0.0201
hlthf                   0.0480      0.0153                         0.0385           0.0424                       0.0103            0.0363
hlthp                   0.2184      0.0263                         0.0660           0.0772                       0.2039            0.0745

SE of the disea coefficient: Poisson 0.0006, scaled 0.0014 (ratio 2.51), robust 0.0016
negative binomial dispersion parameter alpha = 1.309
AIC: Poisson 125491, negative binomial 86955 (lower is better)
```

What to notice:

- **The dispersion is 6.319,** so the Poisson standard errors should be multiplied by its square root, 2.514. The `disea` standard error goes from 0.0006 to 0.0014 when scaled (a ratio of 2.51) and to 0.0016 with the robust estimate.
- **Rescaling and the robust estimate leave the coefficients exactly as they were;** only the standard errors change. So the Poisson fit still gives the ratios, and what changes is how sure you may be. The intervals of section 6 are too narrow by about that factor.
- **A negative binomial model changes the coefficients a little and the standard errors as the scaled version does:** `disea` 0.0388 against 0.0347, standard error 0.0015, and an estimated dispersion $\alpha = 1.309$. Its AIC is 86,955 against 125,491 for the Poisson fit, a large improvement.
- **What this lesson did not check.** Whether counts with too many zeros need a zero-inflated model, how to test for overdispersion formally, and how a negative binomial behaves with an offset were not run here. The checked statement is narrow: on this data set the Poisson variance assumption fails by a factor of about 6, and three corrections agree that the Poisson standard errors are about 2.5 times too small.

## 8. Common Mistakes and How to Fix Them (Hands-on)

**1. Predicting counts with a linear head.** The `cpunish` fit predicted -5.82 executions for one state (section 3). Fix: use a log link, or at least floor the prediction and know why.

**2. Forgetting the inverse link when you predict.** A function that returns `b0 + b1 * x` instead of `exp(b0 + b1 * x)` gives numbers that look like predictions and are not: Practice, exercise 6.

**3. Ignoring exposure.** The naive fit in section 5 reported a rate ratio of 0.860 for a group whose true ratio was 1.8. Fix: put the log of the exposure in as an offset, or use `y / exposure` with `sample_weight=exposure` in scikit-learn.

**4. Using `PoissonRegressor` with its default penalty and calling it a GLM.** `alpha=1.0` shrank the `hlthp` coefficient from 0.218 to 0.019. Fix: pass `alpha=0` for the plain model (this needs a full-rank design matrix, as the documentation says), or tune `alpha` on purpose with cross-validation.

**5. Trusting Poisson standard errors on overdispersed counts.** A dispersion of 6.319 means the standard errors are 2.5 times too small, and the 95% intervals with them. Fix: compute the dispersion, and use a scaled, robust or negative binomial analysis when it is well above 1.

**6. Reading a coefficient as a difference.** A coefficient of 0.0347 does not add 0.0347 visits: it multiplies the expected count by $e^{0.0347} = 1.035$. Fix: exponentiate, and say "times", not "plus".

**7. Taking the log of the counts and fitting a line.** Counts of 0 have no logarithm (31.2% of the visit counts are 0), so rows are dropped or shifted by hand. Fix: fit the Poisson model, which uses zeros as they are.

## Practice (Hands-on, then Advanced)

Nine exercises, then interview questions. The advanced practice at the end needs sections 9 and 10. Try each exercise before you open its answer.

**Conceptual**

<details><summary><strong>1. Name the three parts of a generalized linear model, and say which are shared by linear regression, logistic regression and Poisson regression, and which change.</strong></summary>

A distribution for the target, a linear predictor $\eta = b_0 + b_1 x_1 + \dots$, and a link function $g$ with $g(\mu) = \eta$. The linear predictor is shared by all three. The distribution (Normal, Bernoulli, Poisson) and the link (identity, logit, log) change, which is why the expected value is a straight line, a sigmoid curve, or an exponential curve of $\eta$.

</details>

<details><summary><strong>2. Why does a log link make the effect of a column multiplicative?</strong></summary>

Because $\mu = e^{b_0 + b_1 x} = e^{b_0}\,(e^{b_1})^{x}$. Raising $x$ by one multiplies $\mu$ by $e^{b_1}$ whatever the starting level, so the model speaks in ratios: 2.5 in the lesson's two-group table, 1.035 per chronic disease in the doctor-visit data.

</details>

<details><summary><strong>3. True or false: ordinary least squares on the doctor-visit data predicted negative numbers of visits, which is why Poisson regression is needed.</strong></summary>

False. On those 20,190 people the smallest OLS prediction was 0.11 and no prediction was negative. Negative predictions appeared on the 17 states (3 of 17, down to -5.82), where counts are small and rows few. The doctor-visit data show other reasons for a GLM: spread that grows with the level, and coefficients that are ratios.

</details>

**Numerical**

<details><summary><strong>4. A Poisson variable has mean 3. Find $P(0)$ and $P(2)$.</strong></summary>

$P(0) = e^{-3} = 0.0498$, and $P(2) = e^{-3}\,3^2/2! = 0.0498 \times 4.5 = 0.2240$. The program in the solution of exercise 6 prints both.

</details>

<details><summary><strong>5. A Poisson regression has a coefficient of 0.25 for a column. By how much does one unit change the expected count, and four units?</strong></summary>

One unit multiplies it by $e^{0.25} = 1.2840$, an increase of 28.4%. Four units multiply it by $e^{1.00} = 2.7183$, not by 1.284 four times added: ratios multiply, so $1.284^4 = 2.7183$.

</details>

**Implementation and debugging**

**6.** The model of section 4's six points has $b_0 = -0.8342$ and $b_1 = 0.5357$, and the expected counts should be 0.742, 1.268, 2.166 for $x = 1, 2, 3$. The function below prints negative numbers. Find the bug and fix it.

```python
"""Exercise 6: a Poisson model that predicts a negative number of events. Standard library only.

The coefficients are the ones fitted to the six-point table of the lesson (b0 = -0.8342, b1 = 0.5357), so the expected counts should be
0.742, 1.268, 2.166, ... for x = 1, 2, 3, ... and a positive number for every x.
"""
b0, b1 = -0.8342, 0.5357


def expected_count(x):
    return b0 + b1 * x


for x in range(0, 4):
    print(f"x = {x}: expected count {expected_count(x):.3f}")
```

```text
x = 0: expected count -0.834
x = 1: expected count -0.299
x = 2: expected count 0.237
x = 3: expected count 0.773
```

<details><summary>Solution</summary>

The function returns the linear predictor $\eta$, not the expected count: it is missing the inverse link. The fix is `return exp(b0 + b1 * x)`. The program below applies it, and holds the answers to exercises 4, 5 and 7.

```python
"""Answers to the numerical and implementation exercises. Standard library only, so it runs in the page."""
from math import exp, log

# Exercise 4: a Poisson variable with mean 3.
mu = 3.0
p0 = exp(-mu)
p2 = exp(-mu) * mu ** 2 / 2
print(f"exercise 4: P(0) = e^-3 = {p0:.4f}, P(2) = e^-3 * 3^2 / 2 = {p2:.4f}")

# Exercise 5: a log-link coefficient of 0.25 per unit of x.
b = 0.25
print(f"exercise 5: one unit multiplies the expected count by e^{b} = {exp(b):.4f}, i.e. +{(exp(b) - 1) * 100:.1f}%; four units multiply it by e^{4 * b:.2f} = {exp(4 * b):.4f}")

# Exercise 6: the fixed function. The linear predictor must go through the inverse link, exp.
b0, b1 = -0.8342, 0.5357


def expected_count(x):
    return exp(b0 + b1 * x)


for x in range(0, 4):
    print(f"exercise 6: x = {x}: expected count {expected_count(x):.3f}")


# Exercise 7: the Poisson deviance, and two checks on the six-point table.
def poisson_deviance(y, mu):
    return 2 * sum((yi * log(yi / mi) if yi > 0 else 0.0) - (yi - mi) for yi, mi in zip(y, mu))


y = [1, 1, 2, 4, 6, 11]
print(f"exercise 7: deviance when every expected count equals the observed count: {poisson_deviance(y, y):.4f}")
mean = sum(y) / len(y)
print(f"            deviance when every expected count is the mean {mean:.4f} (the null model): {poisson_deviance(y, [mean] * len(y)):.4f}")
```

```text
exercise 4: P(0) = e^-3 = 0.0498, P(2) = e^-3 * 3^2 / 2 = 0.2240
exercise 5: one unit multiplies the expected count by e^0.25 = 1.2840, i.e. +28.4%; four units multiply it by e^1.00 = 2.7183
exercise 6: x = 0: expected count 0.434
exercise 6: x = 1: expected count 0.742
exercise 6: x = 2: expected count 1.268
exercise 6: x = 3: expected count 2.166
exercise 7: deviance when every expected count equals the observed count: 0.0000
            deviance when every expected count is the mean 4.1667 (the null model): 16.7619
```

</details>

**7.** Write `poisson_deviance(y, mu)`: twice the sum, over rows, of $y\ln(y/\mu) - (y - \mu)$, taking $y \ln(y/\mu)$ as 0 when $y = 0$. Check it on the six-point table with $\mu = y$ (what should it give?) and with $\mu$ equal to the mean of $y$ everywhere (the "null" model).

<details><summary>Solution</summary>

The function is in the program of exercise 6's solution. With $\mu = y$ it gives 0.0000, a perfect fit. With the mean 4.1667 everywhere it gives 16.7619, the null deviance of the six points; the fitted model of section 4 has 0.1988, so the line explains almost all of it.

</details>

**A decision**

<details><summary><strong>8. A constructed scenario, not a documented incident: a service wants to predict how many support tickets a customer will open next month. Some customers joined last week and some three years ago, and the data hold the number of tickets and the number of months each customer has been observed. How do you model it, and what do you check?</strong></summary>

Use a Poisson regression with the log of the months observed as an offset, so the model predicts a rate of tickets per month; in scikit-learn, fit the rate (tickets divided by months) with the months as `sample_weight`, which gave the same coefficients as an offset in section 5. Before trusting the intervals, compute the Pearson chi-squared divided by the degrees of freedom: if it is well above 1, as it was for the doctor visits, scale or use a robust or negative binomial analysis. Score the model on customers it has not seen, with the Poisson deviance.

</details>

**An independent exercise**

**9.** On the `cpunish` data, fit a Poisson regression of executions on income (in units of $10,000) and the South indicator. Report the rate ratio for the South with a 95% interval, compute the dispersion, and redo the interval with standard errors scaled by the square root of the dispersion. What do you conclude?

<details><summary>Solution</summary>

```python
"""Independent exercise: Poisson regression on 17 US states (cpunish): executions on income and region. How trustworthy are the Poisson intervals?"""
import sys
import numpy as np
import statsmodels
import statsmodels.api as sm
import statsmodels.datasets as datasets

print("python", sys.version.split()[0], " numpy", np.__version__, " statsmodels", statsmodels.__version__)
data = datasets.cpunish.load_pandas().data
y = data["EXECUTIONS"]
X = sm.add_constant(data[["INCOME", "SOUTH"]].assign(INCOME=data["INCOME"] / 10000))   # income in units of 10,000 dollars

poisson = sm.GLM(y, X, family=sm.families.Poisson()).fit()
scaled = sm.GLM(y, X, family=sm.families.Poisson()).fit(scale="X2")
dispersion = poisson.pearson_chi2 / poisson.df_resid
print(f"Pearson chi-squared / df = {dispersion:.2f}")
for label, fit in (("Poisson standard errors", poisson), ("scaled by sqrt(dispersion)", scaled)):
    low, high = np.exp(fit.conf_int().loc["SOUTH"])
    print(f"{label:28s} rate ratio for SOUTH = {np.exp(fit.params['SOUTH']):.3f}, 95% interval [{low:.3f}, {high:.3f}]")
ols = sm.OLS(y, X).fit()
print(f"OLS on the same columns predicts below zero for {int((ols.fittedvalues < 0).sum())} states (smallest {ols.fittedvalues.min():.3f}); Poisson smallest {poisson.fittedvalues.min():.2f}")
```

```text
python 3.13.14  numpy 2.6.0  statsmodels 0.15.0
Pearson chi-squared / df = 9.46
Poisson standard errors      rate ratio for SOUTH = 5.905, 95% interval [3.318, 10.509]
scaled by sqrt(dispersion)   rate ratio for SOUTH = 5.905, 95% interval [1.002, 34.782]
OLS on the same columns predicts below zero for 0 states (smallest 0.002); Poisson smallest 1.10
```

The ratio for the South is 5.905 and the plain Poisson interval is 3.318 to 10.509, which says clearly more than 1. But the dispersion is 9.46, so the standard errors are about 3 times too small; with the scaled errors the interval is 1.002 to 34.782, barely above 1. With 17 states the data say the South has more executions but cannot say how many more. (OLS predicts no state below zero here, but the smallest prediction is 0.002.)

</details>

### Interview questions

**Beginner**

> [!interview]
> What is a generalized linear model?

<details><summary>What a strong answer covers</summary>

- Three parts: a distribution for the target from the exponential family, a linear predictor (a weighted sum of the columns), and a link function that connects the expected value to the linear predictor.
- Linear regression (Normal, identity), logistic regression (Bernoulli, logit) and Poisson regression (Poisson, log) are examples. They are fitted by maximum likelihood, in practice by iteratively reweighted least squares.

</details>

> [!interview]
> Why use Poisson regression for counts rather than ordinary least squares?

<details><summary>What a strong answer covers</summary>

- The expected count stays positive, the variance grows with the mean as a count's does (9.72 to 52.67 across the groups of the doctor-visit data), and the coefficients are ratios.
- Be honest about the size of the gain: on the doctor-visit data held-out deviance was 4.1092 against 4.1248, a small difference; on 17 states OLS predicted negative counts for 3.

</details>

> [!interview]
> What does the exponential of a Poisson regression coefficient mean?

<details><summary>What a strong answer covers</summary>

- The ratio by which one unit of that column multiplies the expected count, with the other columns held fixed: 1.035 per chronic disease, 0.767 for an individual deductible plan.
- It is a ratio of rates (a rate ratio), not a difference, and it describes an association in the data, not necessarily a cause.

</details>

**Intermediate**

> [!interview]
> Customers are observed for different lengths of time. How does the Poisson model handle it?

<details><summary>What a strong answer covers</summary>

- With an offset: $\ln \mu = \ln(\text{exposure}) + x^\top b$, the log of the exposure entering with coefficient 1, so the model predicts a rate. Ignoring it reversed the answer in the simulation (0.860 against a true 1.8).
- In scikit-learn, which has no offset, fit `y / exposure` with `sample_weight=exposure`: it matched the offset fit to 7e-10 in the lesson's check.

</details>

> [!interview]
> The variance of your counts is several times the mean. What does that do to a Poisson fit, and what do you do?

<details><summary>What a strong answer covers</summary>

- The coefficients are still estimated (they did not move under rescaling), but the standard errors are too small by about the square root of the dispersion (2.514 for the doctor visits), so the intervals and p-values are too optimistic.
- Options: scale the standard errors, use a robust covariance, or a negative binomial model (variance $\mu + \alpha\mu^2$). In the lesson the negative binomial AIC was 86,955 against 125,491. State what you checked, and test for excess zeros separately.

</details>

> [!interview]
> A colleague fits `PoissonRegressor()` in scikit-learn and compares the coefficients with statsmodels. They differ. Why?

<details><summary>What a strong answer covers</summary>

- scikit-learn's default is `alpha=1.0`, an L2 penalty. With `alpha=0` the coefficients matched statsmodels to 1e-7; with the default the largest difference was 0.1992.
- Also check the tolerance and the number of iterations, and that the design matrix has full rank when `alpha=0`.

</details>

### Advanced practice

<details><summary><strong>Drill 1. (Advanced) Write the Poisson probability mass function in exponential-family form, and read off the natural parameter, the cumulant function and the variance function.</strong></summary>

$p(y;\mu) = e^{-\mu}\mu^{y}/y! = \exp\{\,y \ln\mu - \mu - \ln y!\,\}$. The natural parameter is $\theta = \ln\mu$, the cumulant function is $A(\theta) = e^{\theta}$, and the log of the base measure is $-\ln y!$. The mean is $A'(\theta) = e^{\theta} = \mu$ and the variance is $A''(\theta) = e^{\theta} = \mu$, so the variance function is $V(\mu) = \mu$. Because $\theta = \ln\mu$, the log link makes the linear predictor equal to the natural parameter: the log is the canonical link of the Poisson. Section 9 checks the identity numerically.

</details>

<details><summary><strong>Drill 2. (Advanced) Derive the IRLS step as Newton's method for the Poisson log-likelihood with the log link.</strong></summary>

The log-likelihood is $\ell(b) = \sum_i [y_i x_i^\top b - e^{x_i^\top b} - \ln y_i!]$. Its gradient is $X^\top (y - \mu)$ and its Hessian is $-X^\top W X$ with $W = \text{diag}(\mu)$. Newton's step is $b_{\text{new}} = b + (X^\top W X)^{-1} X^\top (y - \mu)$. Write $z = Xb + W^{-1}(y - \mu)$, so that $X^\top W z = X^\top W X b + X^\top (y - \mu)$; then $b_{\text{new}} = (X^\top W X)^{-1} X^\top W z$, which is the weighted least-squares solution of IRLS. The two coincide because the log link is canonical (the Hessian does not depend on $y$). Section 10 shows the two steps agree to 4e-14 on the doctor-visit data.

</details>

<details><summary><strong>Drill 3. (Advanced) Why does a Poisson regression with an intercept always have fitted counts that add up to the observed counts?</strong></summary>

At the maximum the gradient is zero: $X^\top(y - \mu) = 0$. The first column of $X$ is all ones, so its equation says $\sum_i (y_i - \mu_i) = 0$. That is why the six points of section 4 have 25 observed and 25.0000 expected counts, and the doctor visits have 57,752 of each. With an offset the same holds for the model that includes it; without an intercept it need not.

</details>

## 9. The Poisson Distribution as an Exponential Family (Advanced)

The reason the same fitting recipe works for the Normal, the Bernoulli and the Poisson is that they share a form. A distribution in the exponential family can be written $p(y) = \exp\{y\theta - A(\theta) + c(y)\}$, where $\theta$ is the natural parameter and $A$ the cumulant function, whose first derivative is the mean and whose second is the variance (Drill 1). For the Poisson, $\theta = \ln\mu$ and $A(\theta) = e^{\theta}$, so the mean and the variance are the same number. A link that sets $\eta = \theta$ is the canonical link, and for the Poisson it is the log. The program checks the identity on four cases and computes the derivatives of $A$ by finite differences.

```python
"""The Poisson distribution as an exponential-family member: p(y) = exp(y * theta - A(theta) - log(y!)) with theta = ln(mu) and A(theta) = exp(theta).

Standard library only, so it runs in the page. The variance is the second derivative of A, found here by a finite difference.
"""
from math import exp, lgamma, log

print("   y     mu   direct pmf   exp-family form   same?")
for y, mu in ((0, 0.5), (3, 2.0), (5, 5.0), (12, 7.5)):
    direct = exp(-mu) * mu ** y / exp(lgamma(y + 1))
    theta = log(mu)
    family = exp(y * theta - exp(theta) - lgamma(y + 1))
    print(f"{y:4d} {mu:6.1f} {direct:12.6f} {family:17.6f}   {abs(direct - family) < 1e-12}")

A = exp
h = 1e-4
print("\ntheta    A'(theta) = mean (first derivative)   A''(theta) = variance (second derivative)   mu = exp(theta)")
for theta in (-1.0, 0.0, 1.0, 2.0):
    first = (A(theta + h) - A(theta - h)) / (2 * h)
    second = (A(theta + h) - 2 * A(theta) + A(theta - h)) / h ** 2
    print(f"{theta:5.1f} {first:30.4f} {second:50.4f} {exp(theta):18.4f}")
```

**Observed output (Python 3.13.14, standard library only):**

```text
   y     mu   direct pmf   exp-family form   same?
   0    0.5     0.606531          0.606531   True
   3    2.0     0.180447          0.180447   True
   5    5.0     0.175467          0.175467   True
  12    7.5     0.036575          0.036575   True

theta    A'(theta) = mean (first derivative)   A''(theta) = variance (second derivative)   mu = exp(theta)
 -1.0                         0.3679                                             0.3679             0.3679
  0.0                         1.0000                                             1.0000             1.0000
  1.0                         2.7183                                             2.7183             2.7183
  2.0                         7.3891                                             7.3891             7.3891
```

What to notice:

- **The two ways of writing the probability agree** to 12 decimals in all four cases.
- **$A'$ and $A''$ are both equal to $e^{\theta} = \mu$.** The mean and the variance of a Poisson variable are the same function of $\theta$, which is the variance function $V(\mu) = \mu$ and the source of the funnel of section 3.
- **A different distribution has a different cumulant function and so a different variance function:** the Normal has constant variance, the Bernoulli has $\mu(1 - \mu)$. The recipe stays the same, only $A$ changes.

## 10. The Score Equations, the Deviance and IRLS as Newton's Method (Advanced)

At the best coefficients the gradient of the log-likelihood is zero, which for the log link reads $X^\top(y - \mu) = 0$: the residuals $y - \mu$ are orthogonal to every column of $X$, and, because of the column of ones, they sum to zero. The **deviance** is twice the gap between the log-likelihood of a perfect fit (each $\mu_i = y_i$) and of the fitted model, $D = 2\sum_i [\,y_i\ln(y_i/\mu_i) - (y_i - \mu_i)\,]$; the scikit-learn user guide lists the same expression as the Poisson unit deviance, and the **null deviance** is the same sum with $\mu$ equal to the overall mean. The program checks all three claims on the 20,190 people: the score equations, the deviance by hand against statsmodels, and one Newton step against one IRLS step from the same starting point.

```python
"""What the fitted Poisson model satisfies, on the doctor-visit data: the score equations, the deviance, and IRLS = Newton's method for the log link."""
import sys
import numpy as np
import statsmodels
import statsmodels.api as sm
import statsmodels.datasets as datasets

print("python", sys.version.split()[0], " numpy", np.__version__, " statsmodels", statsmodels.__version__)
data = datasets.randhie.load_pandas().data
columns = ["lncoins", "idp", "physlm", "disea", "hlthg", "hlthf", "hlthp"]
X = sm.add_constant(data[columns]).to_numpy()
y = data["mdvis"].to_numpy(dtype=float)
fit = sm.GLM(y, X, family=sm.families.Poisson()).fit()
mu = fit.fittedvalues

print(f"\nscore equations X'(y - mu) = 0 at the fit: largest absolute entry {np.max(np.abs(X.T @ (y - mu))):.2e}")
print(f"  first one (the intercept column): sum of observed {y.sum():.0f}, sum of fitted {mu.sum():.4f}")
by_hand = 2 * np.sum(np.where(y > 0, y * np.log(np.where(y > 0, y, 1) / mu), 0.0) - (y - mu))
print(f"deviance by hand {by_hand:.4f}, statsmodels {fit.deviance:.4f}; null deviance {fit.null_deviance:.4f}")

# One step from a starting point, by Newton's method on the log-likelihood and by IRLS: the same new coefficients.
beta = np.zeros(X.shape[1])
beta[0] = np.log(y.mean())                         # start at the null model
mu0 = np.exp(X @ beta)
gradient = X.T @ (y - mu0)
hessian = -(X.T @ (mu0[:, None] * X))              # second derivative of the log-likelihood
newton = beta - np.linalg.solve(hessian, gradient)
z = X @ beta + (y - mu0) / mu0
irls = np.linalg.solve(X.T @ (mu0[:, None] * X), X.T @ (mu0 * z))
print(f"\none step from the null model: largest difference between the Newton and the IRLS coefficients {np.max(np.abs(newton - irls)):.2e}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, statsmodels 0.15.0):**

```text
python 3.13.14  numpy 2.6.0  statsmodels 0.15.0

score equations X'(y - mu) = 0 at the fit: largest absolute entry 6.40e-08
  first one (the intercept column): sum of observed 57752, sum of fitted 57752.0000
deviance by hand 84569.7137, statsmodels 84569.7137; null deviance 92389.4241

one step from the null model: largest difference between the Newton and the IRLS coefficients 4.02e-14
```

What to notice:

- **The score equations hold to 6e-08,** the tolerance of the fitting routine, and the fitted visits add up to the observed 57,752.
- **The deviance by hand is 84,569.7137, equal to statsmodels'.** Against the null deviance of 92,389.4241 the columns remove about 8.5% of the deviance: most of the variation in visits is not in these seven columns.
- **One Newton step and one IRLS step from the null model differ by 4e-14.** They are the same algorithm for the log link, as Drill 2 shows; for a link that is not canonical they are not, and IRLS then uses the expected rather than the observed Hessian.

## Cheat Sheet

> [!cheatsheet] Generalized linear models and Poisson regression
> ### The moves
> - `sm.GLM(y, X, family=sm.families.Poisson()).fit()`: the plain Poisson GLM; add `offset=np.log(exposure)` or `exposure=exposure`
> - `PoissonRegressor(alpha=0).fit(X, y)`: scikit-learn, unpenalised; the default `alpha=1.0` penalises
> - `np.exp(fit.params)`: rate ratios; `np.exp(fit.conf_int())`: their 95% intervals
> - `fit.pearson_chi2 / fit.df_resid`: the dispersion (about 1 for a Poisson); `fit.fit(scale="X2")` rescales the standard errors
> - `mean_poisson_deviance(y_true, y_pred)`: the score for a count model (predictions must be positive)
>
> ### Decide
> - A count that cannot be negative: Poisson with a log link.
> - Different observation time: an offset of the log of the time; in scikit-learn use `y / exposure` with `sample_weight=exposure`.
> - Dispersion well above 1: scaled or robust standard errors, or a negative binomial model.
> - Only the prediction matters and counts are large: OLS can be close (doctor visits: deviance 4.1248 against 4.1092).
>
> ### Numbers worth remembering
> - Two groups with means 2 and 5: $b_0 = \ln 2 = 0.693$, $b_1 = \ln 2.5 = 0.916$, ratio 2.5.
> - A Poisson variable has variance = mean (mean 5: variance 5.0000).
> - 17 states: OLS predicted below zero for 3, down to -5.82; Poisson never below 0.53.
> - Doctor visits (20,190 people): variance 5 to 9 times the mean; dispersion 6.319; standard errors 2.51 times too small.
> - IRLS: 7 rounds to converge; agrees with statsmodels to 6e-13 and with scikit-learn (`alpha=0`) to 1e-7.
> - Ignoring exposure reported a rate ratio of 0.860 where the truth was 1.8; with the offset 1.722.
>
> ### Traps
> - `PoissonRegressor()` with its default penalty is not the plain GLM.
> - A function that returns the linear predictor and calls it the expected count.
> - Exposure ignored: the answer can reverse.
> - Poisson standard errors on overdispersed counts: intervals far too narrow.
> - A coefficient read as an addition instead of a ratio.
>
> ### Before you ship
> - [ ] Plot variance against mean by group, and compute the dispersion.
> - [ ] Put exposure in as an offset (or as the weight on the rate).
> - [ ] Report ratios with their intervals, and say which standard errors they use.
> - [ ] Score on held-out rows with the Poisson deviance and compare with the training mean.

## Further Reading and Sources

- [scikit-learn user guide: Generalized Linear Models](https://scikit-learn.org/stable/modules/linear_model.html): says a GLM extends linear models by an inverse link function and a unit deviance, lists the Poisson unit deviance $2(y\log\frac{y}{\hat y} - y + \hat y)$, and suggests a Poisson with a log link when the target values are counts (sections 2, 4 and 10).
- [scikit-learn: `PoissonRegressor`](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.PoissonRegressor.html): the default `alpha=1.0`, `alpha = 0` equivalent to an unpenalised GLM with a full-rank design matrix (sections 4 and 8).
- [statsmodels: `GLM`](https://www.statsmodels.org/stable/generated/statsmodels.genmod.generalized_linear_model.GLM.html): the `offset` and `exposure` arguments; "Exposure is only valid if the log link is used" (section 5).
- [statsmodels: generalized linear models](https://www.statsmodels.org/stable/glm.html): its example output reports `Method: IRLS`, and the references include Green (1984), "Iteratively reweighted least squares for maximum likelihood estimation" (section 4).
- [statsmodels: `NegativeBinomial`](https://www.statsmodels.org/stable/generated/statsmodels.discrete.discrete_model.NegativeBinomial.html): the `nb2` form, with variance $\mu + \alpha\mu^2$ (section 7).
- [statsmodels dataset: randhie](https://www.statsmodels.org/stable/datasets/generated/randhie.html): the RAND Health Insurance Experiment data, 20,190 observations, `mdvis` the number of outpatient visits to a doctor (sections 3 to 7).
- [statsmodels dataset: cpunish](https://www.statsmodels.org/stable/datasets/generated/cpunish.html): executions in 17 US states in 1996, from Jeff Gill's textbook on generalized linear models (sections 3 and Practice).

## Next

Continue to **[Multiclass Classification: Softmax and One-vs-Rest](../05-multiclass-softmax-and-one-vs-rest/README.md)**, which generalises logistic regression to more than two classes with the softmax, another member of the family of linear models fitted by maximum likelihood.

[← Previous Module](../04-logistic-regression-and-odds-ratios/README.md) | [Track Overview](../README.md) | [Next Module →](../05-multiclass-softmax-and-one-vs-rest/README.md)
