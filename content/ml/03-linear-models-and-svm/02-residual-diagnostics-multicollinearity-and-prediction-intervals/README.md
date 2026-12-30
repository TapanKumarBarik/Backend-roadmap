# Residual Diagnostics, Multicollinearity, and Prediction Intervals

## What You Will Learn

- Read a residual plot and name the three patterns that matter (a curve, a funnel, an outlier), with the number that shows each one on real data.
- Compute the variance inflation factor of a column by hand, and show with 1,000 resamples that correlated columns make coefficients swing while predictions stay put.
- Build a 95% prediction interval for a new row from a formula, tell it from a confidence interval, and check that it holds about 95% of new rows.

## Before You Start

- [Ordinary Least Squares and the Normal Equation](../00-ordinary-least-squares-and-normal-equation/README.md) for the fitted line, the residual and R squared.
- [Train, Validation and Test Splits](../../01-ml-foundations-and-evaluation/02-train-validation-test-splits-and-data-leakage/README.md) for why the score on held-out rows is the honest one.
- You need to read short Python programs: lists, `for` loops and functions. No statistics beyond what the lesson defines.
- Nothing from later lessons is needed. [Gradient descent](../01-gradient-descent-for-linear-regression/README.md) finds the same line, so everything here applies to a line found that way, and [regularization](../03-regularization-ridge-lasso-and-elasticnet/README.md) is one of the cures this lesson points to.

## How to Read This Lesson

| Level | Sections | Reading time | You will be able to |
|---|---|---:|---|
| Core | In 60 Seconds, Why This Matters, and sections 1 to 4 | about 15 minutes | Read residuals of six points by hand, recognise a curve, a funnel and an outlier, compute a variance inflation factor, and tell a confidence interval from a prediction interval |
| Hands-on | 5 to 7, and Practice | about 15 minutes, plus running the programs | Measure the damage of correlated columns, check an interval's coverage on held-out rows, and avoid the common mistakes |
| Advanced | 8 to 10, and the advanced practice | optional, about 5 minutes | Explain studentized residuals and Cook's distance, derive the extra "1" in a prediction interval, and read variance inflation off a matrix inverse |

Reading time counts the prose at 210 words a minute (the figure the site uses), with code and its output left out; running the programs and doing the practice takes longer.

## In 60 Seconds

A fitted line comes with a number (R squared) for how much variation it explains, and that number can look fine when the fit is wrong. Three checks after every fit tell you whether to trust it. **The residuals** (observed minus fitted) should look like an even band of noise when plotted against the fitted values; a shape means the model is wrong in a way you can name. **The variance inflation factor** says how much a column's coefficient is blurred by the other columns that say the same thing. **A prediction interval** says where a new row will land, which is wider than where the line is.

| What you see | Name | What it means | What to try |
|---|---|---|---|
| Residuals form a U or an arch | curve | the line has the wrong shape | transform a column, add a term |
| The band of residuals widens to the right | funnel | the error grows with the level | take the log of the target, or report intervals by region |
| One point sits far from the rest | outlier | one row pulls the fit | look at the row, then refit without it and compare |
| A coefficient changes sign between resamples | correlated columns | two columns carry the same signal | drop or combine one, or use a penalty |

The number that tells you the intervals work is their coverage on rows the model never saw: a 90% prediction interval held 0.901 of held-out diabetes patients in section 6, and the 90% confidence interval for the line held 0.139 of them.

> [!TIP]
> **The Golden Rule of Diagnostics:** R squared, coefficients and p-values all assume the shape of the model is right. Plot the residuals first, measure how the columns overlap second, and quote a prediction interval, not a confidence interval, when someone asks "what will the next one be?"

---

## Why This Matters (Core)

You fit a regression and the summary says R squared is 0.97. It is tempting to stop. On the real data of section 2, a straight line through the US real GDP by quarter has R squared 0.9692, and its residuals trace a clean U: the line is too high at both ends and too low in the middle. The summary number was high and the model was the wrong shape.

After any fit, three questions decide whether you can use it. Is the shape right (the residuals)? Can I read each coefficient (the variance inflation)? How sure am I about one new case (the prediction interval)? For a model behind an API, the first protects against a silent wrong shape, the second against a coefficient that flips after the next data refresh, and the third is the range the caller wants for the next request.

> **Where the data come from.** Sections 1 and 4 use two six-row tables constructed for this lesson so the arithmetic fits on a page. Everything else uses data that ships with statsmodels (US quarterly macro data, a chemical plant's stack-loss log) or scikit-learn (wines, diabetes patients), named where they appear. Every number below is from a program run for this lesson.

## 1. Six Points and Their Residuals (Core)

Here are six points. The y values rise and then flatten:

| x | 1 | 2 | 3 | 4 | 5 | 6 |
|:--|--:|--:|--:|--:|--:|--:|
| y | 2 | 5 | 7 | 8 | 8 | 7 |

**Your turn.** The best line through them (least squares, from the [first lesson of this track](../00-ordinary-least-squares-and-normal-equation/README.md)) is $y = 2.6667 + 1.0000\,x$. For each x, work out the fitted value on the line and the residual, which is the observed y minus the fitted y. Then look only at the signs of the six residuals.

<details><summary>Answer</summary>

The fitted values are 3.667, 4.667, 5.667, 6.667, 7.667 and 8.667. The residuals are $-1.667, +0.333, +1.333, +1.333, +0.333, -1.667$: the signs read minus, plus, plus, plus, plus, minus.

</details>

A **residual** is what the line got wrong for one row: observed minus fitted. If the line has the right shape, the residuals are noise and their signs should come in a mixed order. Here they come in one block of positives between two negatives. The line is too high at both ends and too low in the middle, which is what a curve that bends over looks like to a straight line. The program does the same arithmetic.

```python
"""Fit a line to six points by hand and look at the residuals. Standard library only, so it runs in the page.

The table is constructed for this lesson: the y values rise and then flatten, so they are not on a line.
"""

x = [1, 2, 3, 4, 5, 6]
y = [2, 5, 7, 8, 8, 7]

n = len(x)
mean_x = sum(x) / n
mean_y = sum(y) / n
sxx = sum((xi - mean_x) ** 2 for xi in x)
sxy = sum((xi - mean_x) * (yi - mean_y) for xi, yi in zip(x, y))
slope = sxy / sxx
intercept = mean_y - slope * mean_x
print(f"mean x {mean_x}, mean y {mean_y:.4f}, Sxx {sxx}, Sxy {sxy}")
print(f"fitted line: y = {intercept:.4f} + {slope:.4f} * x\n")

print(" x   y   fitted   residual (y - fitted)")
residuals = []
for xi, yi in zip(x, y):
    fitted = intercept + slope * xi
    residuals.append(yi - fitted)
    print(f"{xi:2d} {yi:3d} {fitted:8.4f} {residuals[-1]:+9.4f}")

sse = sum(r * r for r in residuals)
sst = sum((yi - mean_y) ** 2 for yi in y)
print(f"\nsum of residuals {round(sum(residuals), 9) + 0.0:.4f} (always 0 for a line with an intercept)")
print(f"sum of squared residuals {sse:.4f}, R^2 = 1 - {sse:.4f}/{sst:.4f} = {1 - sse / sst:.4f}")
signs = "".join("+" if r > 0 else "-" for r in residuals)
print(f"signs of the residuals in order of x: {signs}")
```

**Observed output (Python 3.13.14, standard library only):**

```text
mean x 3.5, mean y 6.1667, Sxx 17.5, Sxy 17.5
fitted line: y = 2.6667 + 1.0000 * x

 x   y   fitted   residual (y - fitted)
 1   2   3.6667   -1.6667
 2   5   4.6667   +0.3333
 3   7   5.6667   +1.3333
 4   8   6.6667   +1.3333
 5   8   7.6667   +0.3333
 6   7   8.6667   -1.6667

sum of residuals 0.0000 (always 0 for a line with an intercept)
sum of squared residuals 9.3333, R^2 = 1 - 9.3333/26.8333 = 0.6522
signs of the residuals in order of x: -++++-
```

What to notice:

- **The residuals add to zero.** That is always true of a line with an intercept, so a sum of zero tells you nothing about the fit. The order and the sizes do.
- **R squared is 0.6522, which does not sound broken.** The summary hid a pattern that the sign string `-++++-` shows at once.

**Try it.** *Predict:* change the last y from 7 to 10. What happens to the signs and to R squared? *Run:* edit the list and press Run. *Explain:* why did the pattern change?

<details><summary>Answer</summary>

The signs become `-+++--` and R squared rises to 0.9080 (the sum of squared residuals falls from 9.3333 to 3.6190). The data now rise almost steadily, so a line fits better. Six points are few: a pattern in six residuals is a hint to plot more data, not a verdict.

</details>

## 2. Reading a Residual Plot: Curve, Funnel, Outlier (Core)

To see the residuals of many rows at once, plot them. Put the **fitted value** on the horizontal axis and the **residual** on the vertical axis, and draw a dashed line at zero. A healthy fit gives a horizontal band of even width around that line with no shape in it. Three departures are common, and each has a different cure.

**Pattern 1: a curve.** US real gross domestic product by quarter, 1959 to 2009 (203 quarters, from the macrodata set bundled with statsmodels, compiled from the Federal Reserve Bank of St. Louis), fitted with a straight line in time:

```python
"""Pattern 1, a curve: US real GDP by quarter, 1959 to 2009 (the macrodata set bundled with statsmodels), fitted with a straight line in time."""
import sys
import numpy as np
import pandas as pd
import statsmodels
import statsmodels.api as sm
import statsmodels.datasets as datasets
from statsmodels.stats.stattools import durbin_watson

print("python", sys.version.split()[0], " numpy", np.__version__, " pandas", pd.__version__, " statsmodels", statsmodels.__version__)
data = datasets.macrodata.load_pandas().data
t = np.arange(len(data), dtype=float)          # quarters since 1959 Q1
gdp = data["realgdp"].to_numpy()               # billions of chained 2005 US dollars, annual rate
print(f"{len(data)} quarters, 1959 Q1 to 2009 Q3; real GDP from {gdp[0]:.0f} to {gdp[-1]:.0f}\n")

for label, target in (("GDP", gdp), ("log(GDP)", np.log(gdp))):
    fit = sm.OLS(target, sm.add_constant(t)).fit()
    quarters = pd.qcut(fit.fittedvalues, 4, labels=["lowest", "second", "third", "highest"])
    mean_resid = pd.Series(fit.resid).groupby(quarters, observed=True).mean()
    scale = fit.resid.std()
    print(f"{label:9s} R^2 = {fit.rsquared:.4f}, residual std {scale:.4g}, Durbin-Watson {durbin_watson(fit.resid):.3f}")
    print("          mean residual by quarter of the fitted values, in residual standard deviations: "
          + "  ".join(f"{name} {value / scale:+.2f}" for name, value in mean_resid.items()))
```

**Observed output (Python 3.13.14, NumPy 2.6.0, pandas 3.1.2, statsmodels 0.15.0):**

```text
python 3.13.14  numpy 2.6.0  pandas 3.1.2  statsmodels 0.15.0
203 quarters, 1959 Q1 to 2009 Q3; real GDP from 2710 to 12990

GDP       R^2 = 0.9692, residual std 562.8, Durbin-Watson 0.011
          mean residual by quarter of the fitted values, in residual standard deviations: lowest +0.79  second -0.74  third -1.01  highest +0.94
log(GDP)  R^2 = 0.9938, residual std 0.03651, Durbin-Watson 0.058
          mean residual by quarter of the fitted values, in residual standard deviations: lowest -0.35  second +0.44  third +0.08  highest -0.17
```

![Two panels. On the left, 203 quarters of US real GDP from 1959 to 2009 with a straight line fitted in time: the points bend away from the line. On the right, the residuals plotted against the fitted values form a U: positive at both ends and negative in the middle, so the straight line is the wrong shape.](images/residual-curve.svg)

*The line is a good summary of a bent set of points. R squared is 0.9692, and the residuals are a U.*

What to notice:

- **The mean residual by quarter of the fitted values goes +0.79, -0.74, -1.01, +0.94** residual standard deviations: positive, negative, negative, positive. That is the U of the picture as numbers.
- **Taking the log of GDP removes most of it.** The same four numbers become -0.35, +0.44, +0.08, -0.17, and R squared rises from 0.9692 to 0.9938. A series that grows by a roughly constant percentage is straight on a log scale.
- **A curve is cured by changing the shape:** transform a column or the target, or add a square term ([polynomial features](../02-polynomial-features-and-model-complexity/README.md)).
- **The Durbin-Watson number is a warning of a different kind.** It is approximately $2(1 - r)$ for the correlation $r$ between each residual and the one before (the statsmodels documentation says so), so it is near 2 for unrelated residuals and near 0 when each follows the last. It is 0.011 for the straight line and 0.058 after the log, so even the fixed fit has residuals that drift slowly: successive quarters are not independent draws, and the interval formulas of section 4 assume they are.

**Pattern 2: a funnel.** Proline (one of the 13 chemical measurements) against alcohol in 178 wines of scikit-learn's wine data. The spread of the residuals is measured in each third of the fitted values:

```python
"""Pattern 2, a funnel: proline against alcohol in 178 wines (scikit-learn's wine data), before and after taking the log of proline."""
import sys
import numpy as np
import pandas as pd
import sklearn
import statsmodels.api as sm
from sklearn.datasets import load_wine

print("python", sys.version.split()[0], " numpy", np.__version__, " pandas", pd.__version__, " scikit-learn", sklearn.__version__)
wine = load_wine(as_frame=True).frame
print(f"{len(wine)} wines; proline from {wine['proline'].min():.0f} to {wine['proline'].max():.0f}, alcohol from {wine['alcohol'].min():.2f} to {wine['alcohol'].max():.2f}\n")

for label, target in (("proline", wine["proline"]), ("log(proline)", np.log(wine["proline"]))):
    fit = sm.OLS(target, sm.add_constant(wine["alcohol"])).fit()
    thirds = pd.qcut(fit.fittedvalues, 3, labels=["low", "middle", "high"])
    spread = pd.Series(fit.resid).groupby(thirds, observed=True).std()
    print(f"{label:13s} R^2 = {fit.rsquared:.3f}; residual std by third of the fitted values: "
          + "  ".join(f"{k} {v:.3g}" for k, v in spread.items()) + f"   (high / low = {spread['high'] / spread['low']:.2f})")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, pandas 3.1.2, scikit-learn 1.10.0):**

```text
python 3.13.14  numpy 2.6.0  pandas 3.1.2  scikit-learn 1.10.0
178 wines; proline from 278 to 1680, alcohol from 11.03 to 14.83

proline       R^2 = 0.414; residual std by third of the fitted values: low 178  middle 212  high 313   (high / low = 1.76)
log(proline)  R^2 = 0.406; residual std by third of the fitted values: low 0.323  middle 0.286  high 0.352   (high / low = 1.09)
```

![Two panels of residuals against fitted values for proline on alcohol in 178 wines. With raw proline the spread widens from left to right: the residual standard deviation is 178 in the lowest third of fitted values and 313 in the highest, a ratio of 1.76. With the log of proline the spread is even across the plot, the ratio is 1.09. Amber bars mark plus and minus two standard deviations in each third.](images/residual-funnel.svg)

*Left: the band widens as the fitted value rises. Right: the log of the target gives an even band.*

What to notice:

- **The residual spread is 178, 212 and 313 in the three thirds,** 1.76 times wider at the top than at the bottom. The error is not a fixed size: it grows with the level, which is common for quantities that cannot go below zero.
- **The log fixes it** (a ratio of 1.09), and R squared barely moves (0.414 to 0.406). The log changed the error, not the fit.
- **What a funnel breaks:** every interval, in a predictable way: too wide where the data are quiet and too narrow where they are noisy. Section 6 measures it.

**Pattern 3: an outlier.** Twenty-one days of a plant that oxidises ammonia to make nitric acid (the stack-loss data of Brownlee, 1965, bundled with statsmodels). A **studentized residual** is a residual divided by an estimate of its own standard deviation, so a value beyond about 3 in size is rare for a well-fitted point (section 8 derives it). **Cook's distance** measures how much all the fitted values move if one row is left out.

```python
"""Pattern 3, an outlier: 21 days of a plant that makes nitric acid (the stack-loss data bundled with statsmodels, Brownlee 1965)."""
import sys
import numpy as np
import pandas as pd
import statsmodels
import statsmodels.api as sm
import statsmodels.datasets as datasets

print("python", sys.version.split()[0], " numpy", np.__version__, " pandas", pd.__version__, " statsmodels", statsmodels.__version__)
data = datasets.stackloss.load_pandas()
X, y = sm.add_constant(data.exog), data.endog
fit = sm.OLS(y, X).fit()
print(f"{len(y)} days; stack loss from {y.min():.0f} to {y.max():.0f}; R^2 = {fit.rsquared:.3f}, residual standard error {np.sqrt(fit.scale):.3f}\n")

influence = fit.get_influence()
table = pd.DataFrame({"day": np.arange(1, len(y) + 1), "residual": fit.resid, "studentized": influence.resid_studentized_external,
                      "leverage": influence.hat_matrix_diag, "Cook": influence.cooks_distance[0]})
print("the four largest |studentized residual|:")
print(table.reindex(table["studentized"].abs().sort_values(ascending=False).index).head(4).round(3).to_string(index=False))
print(f"\nrule of thumb for leverage: 2 * columns / rows = {2 * X.shape[1] / len(y):.3f}; days above it: {int((table['leverage'] > 2 * X.shape[1] / len(y)).sum())}")

kept = table["day"] != 21
refit = sm.OLS(y[kept.to_numpy()], X[kept.to_numpy()]).fit()
print("\ncoefficients with all 21 days:      " + "  ".join(f"{k} {v:+.3f}" for k, v in fit.params.items()))
print("coefficients without day 21:        " + "  ".join(f"{k} {v:+.3f}" for k, v in refit.params.items()))
print(f"residual standard error: {np.sqrt(fit.scale):.3f} with day 21, {np.sqrt(refit.scale):.3f} without")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, pandas 3.1.2, statsmodels 0.15.0):**

```text
python 3.13.14  numpy 2.6.0  pandas 3.1.2  statsmodels 0.15.0
21 days; stack loss from 7 to 42; R^2 = 0.914, residual standard error 3.243

the four largest |studentized residual|:
 day  residual  studentized  leverage  Cook
  21    -7.238       -3.330     0.285 0.692
   4     5.698        2.052     0.129 0.131
   3     4.556        1.618     0.175 0.126
   1     3.235        1.209     0.302 0.154

rule of thumb for leverage: 2 * columns / rows = 0.381; days above it: 1

coefficients with all 21 days:      const -39.920  AIRFLOW +0.716  WATERTEMP +1.295  ACIDCONC -0.152
coefficients without day 21:        const -43.704  AIRFLOW +0.889  WATERTEMP +0.817  ACIDCONC -0.107
residual standard error: 3.243 with day 21, 2.569 without
```

![A bar chart of the studentized residual of each of 21 days of the stack-loss data. Twenty bars lie between about minus 1.1 and plus 2.1; the bar for day 21 reaches -3.33, beyond the minus 3 line, and its Cook's distance is 0.69.](images/residual-outlier.svg)

*Twenty days sit within about two units of zero. Day 21 is at -3.33.*

What to notice:

- **Day 21 stands alone:** a studentized residual of -3.330 where the next largest is 2.052, and a Cook's distance of 0.692 against 0.154 for the next.
- **One row of 21 moves the coefficients.** Without day 21 the water-temperature coefficient goes from +1.295 to +0.817 and the airflow coefficient from +0.716 to +0.889, and the residual standard error falls from 3.243 to 2.569.
- **What to do is not "delete it".** Look at the row (a typing slip, a sensor fault, a rare event?), refit without it, and say how much the answer moved. The program cannot tell you why day 21 differs.

## 3. When Columns Move Together: Variance Inflation (Core)

**The problem.** Two columns that carry almost the same information, such as total and LDL cholesterol, put the model in a bind: it can give the credit to either one, or split it. The fit and its predictions are fine, but the individual coefficients are blurred.

**The numbers.** For two columns with correlation $r$, the table below says how much each one's coefficient is blurred.

| Correlation $r$ | 0 | 0.5 | 0.9 | 0.99 |
|:--|--:|--:|--:|--:|
| Blur factor $1/(1-r^2)$ | 1.00 | 1.33 | 5.26 | 50.25 |

**The formula.** The **variance inflation factor** (VIF) of column $j$ is

$$\text{VIF}_j = \frac{1}{1 - R_j^{2}}$$

| Symbol | Meaning |
|:---:|:---|
| $\text{VIF}_j$ | how many times larger the variance of column $j$'s coefficient is than it would be if column $j$ were unrelated to the other columns |
| $R_j^{2}$ | the R squared you get by predicting column $j$ from all the other columns (not from the target) |

**The substitution.** With two columns the other column's R squared is just $r^2$. At $r = 0.9$, $R_j^2 = 0.81$ and $\text{VIF} = 1/(1 - 0.81) = 5.26$. The standard error of the coefficient is the square root of the variance, so it grows by $\sqrt{5.26} = 2.29$ times.

**What the number means.**

- *Why this form?* If the other columns can predict column $j$ almost perfectly ($R_j^2$ near 1), column $j$ adds almost nothing the others lack, so the data hold little evidence for its own coefficient. The factor blows up as $R_j^2$ approaches 1.
- *Is 5 or 10 a limit?* Those are conventions people use to decide when to look closer. Nothing in the mathematics marks them; the section 5 measurements show what a VIF of 59 does.
- *What does it not mean?* A high VIF says a coefficient is imprecise, not that predictions are bad (section 5 measures this).

The program checks the claim by simulation: it makes two columns with correlation $r$, builds $y = a + b + \text{noise}$, fits it 200 times, and measures how much the coefficient of $a$ wanders.

```python
"""How much does a correlated partner inflate the uncertainty of a coefficient? Standard library only, so it runs in the page.

With two features whose correlation is r, the variance inflation factor of each is 1 / (1 - r^2). The standard error grows by its square root.
The rows are simulated here with a fixed seed so the output is the same every time.
"""
import random
from math import sqrt

random.seed(0)


def slope_standard_error(r, n=400):
    """Simulate y = 1 * a + 1 * b + noise with corr(a, b) = r and return the spread of the fitted coefficient of a over 200 repeats."""
    estimates = []
    for _ in range(200):
        a = [random.gauss(0, 1) for _ in range(n)]
        b = [r * ai + sqrt(1 - r * r) * random.gauss(0, 1) for ai in a]
        y = [ai + bi + random.gauss(0, 1) for ai, bi in zip(a, b)]
        # least squares for two features (no intercept: everything has mean about 0), via the 2 x 2 normal equations
        saa = sum(ai * ai for ai in a)
        sbb = sum(bi * bi for bi in b)
        sab = sum(ai * bi for ai, bi in zip(a, b))
        say = sum(ai * yi for ai, yi in zip(a, y))
        sby = sum(bi * yi for bi, yi in zip(b, y))
        det = saa * sbb - sab * sab
        estimates.append((sbb * say - sab * sby) / det)
    mean = sum(estimates) / len(estimates)
    return sqrt(sum((e - mean) ** 2 for e in estimates) / (len(estimates) - 1))


print("correlation r   VIF = 1/(1-r^2)   sqrt(VIF)   spread of the coefficient of a over 200 repeats   ratio to r = 0")
baseline = None
for r in (0.0, 0.5, 0.9, 0.99):
    vif = 1 / (1 - r * r)
    spread = slope_standard_error(r)
    baseline = baseline or spread
    print(f"{r:13.2f} {vif:17.2f} {sqrt(vif):10.2f} {spread:46.4f} {spread / baseline:15.2f}")
```

**Observed output (Python 3.13.14, standard library only):**

```text
correlation r   VIF = 1/(1-r^2)   sqrt(VIF)   spread of the coefficient of a over 200 repeats   ratio to r = 0
         0.00              1.00       1.00                                         0.0504            1.00
         0.50              1.33       1.15                                         0.0546            1.08
         0.90              5.26       2.29                                         0.1136            2.25
         0.99             50.25       7.09                                         0.3798            7.54
```

What to notice:

- **The spread of the coefficient grows as the square root of the VIF,** to within the noise of 200 repeats: 2.25 times at $r = 0.9$ (the formula says 2.29) and 7.54 times at $r = 0.99$ (it says 7.09).
- **At $r = 0.5$ the blur is small:** the formula says 1.15 times and the run gave 1.08. Moderate correlation is not a problem.

**Try it.** *Predict:* at $r = 0.95$, what is the VIF, and how many times wider is the coefficient's spread? *Run:* change the list of correlations to `(0.0, 0.95)`. *Explain:* does the simulated spread match the formula?

<details><summary>Answer</summary>

$1/(1 - 0.9025) = 10.26$, so the formula predicts a spread of $\sqrt{10.26} = 3.20$ times. The run printed 2.90 times, within about 10% of that, which is the size of the noise from 200 repeats.

</details>

## 4. Confidence Interval or Prediction Interval? (Core)

**The problem.** A line gives one number for a new x. A caller wants a range. There are two different ranges, and they answer different questions: where is the line (the confidence interval for the mean), and where will one new observation fall (the prediction interval)?

**The numbers.** A second constructed table of six points, nearly on a line:

| x | 1 | 2 | 3 | 4 | 5 | 6 |
|:--|--:|--:|--:|--:|--:|--:|
| y | 1.8 | 3.1 | 3.4 | 5.2 | 5.4 | 6.9 |

The fitted line is $y = 0.8800 + 0.9771\,x$, and the typical size of a residual is $s = 0.3778$.

**The formulas.** For a new value $x_0$, the prediction is $\hat y_0$, and the two 95% intervals are $\hat y_0$ plus or minus

$$t \cdot s\sqrt{\frac{1}{n} + \frac{(x_0 - \bar x)^2}{S_{xx}}} \quad\text{(confidence)} \qquad\qquad t \cdot s\sqrt{1 + \frac{1}{n} + \frac{(x_0 - \bar x)^2}{S_{xx}}} \quad\text{(prediction)}$$

| Symbol | Meaning |
|:---:|:---|
| $s$ | residual standard error: the square root of (sum of squared residuals divided by $n - 2$), in the units of $y$ |
| $n$ | the number of rows used to fit the line |
| $\bar x$, $S_{xx}$ | the mean of the x values, and the sum of squared distances of the x values from it |
| $t$ | the 97.5th percentile of the t distribution with $n - 2$ degrees of freedom (2.776 for 4): a table value, a little above 1.96 when rows are few |

**The substitution at $x_0 = 3.5$** (the middle of the data, so the distance term is zero), with $n = 6$:

$$\text{confidence: } 2.776 \times 0.3778 \times \sqrt{\tfrac{1}{6}} = 0.4281 \qquad \text{prediction: } 2.776 \times 0.3778 \times \sqrt{1 + \tfrac{1}{6}} = 1.1327$$

**What the numbers mean.**

- *Why is the prediction interval wider?* The confidence interval is only the uncertainty of the line. A new row also carries its own noise, of size $s$ again, and that is the extra **1** under the square root. It is larger than the other terms here, so it dominates.
- *Why the distance term?* A line fitted to data between 1 and 6 is better pinned down near 3.5 than far away, like a seesaw that balances in the middle; section 9 shows where the term comes from.
- *What does 95% mean?* If you could repeat the whole experiment (draw rows, fit, draw a new row) many times, about 95% of the prediction intervals would hold the new row. Section 6 does exactly that.

```python
"""Confidence interval and prediction interval for one new x, by hand. Standard library only, so it runs in the page.

The table is constructed for this lesson. 2.776 is the 97.5th percentile of the t distribution with 4 degrees of freedom
(the lesson's next program checks it with SciPy).
"""
from math import sqrt

x = [1, 2, 3, 4, 5, 6]
y = [1.8, 3.1, 3.4, 5.2, 5.4, 6.9]
T_975 = 2.776  # t distribution, n - 2 = 4 degrees of freedom

n = len(x)
mean_x, mean_y = sum(x) / n, sum(y) / n
sxx = sum((xi - mean_x) ** 2 for xi in x)
slope = sum((xi - mean_x) * (yi - mean_y) for xi, yi in zip(x, y)) / sxx
intercept = mean_y - slope * mean_x
sse = sum((yi - intercept - slope * xi) ** 2 for xi, yi in zip(x, y))
s = sqrt(sse / (n - 2))  # typical size of a residual, in the units of y
print(f"line: y = {intercept:.4f} + {slope:.4f} x, residual standard error s = {s:.4f} (from {n - 2} degrees of freedom)")

print("\n new x  prediction   half-width of 95% CI   half-width of 95% PI   95% PI")
for x0 in (3.5, 6, 9):
    pred = intercept + slope * x0
    se_mean = s * sqrt(1 / n + (x0 - mean_x) ** 2 / sxx)       # uncertainty of the line itself at x0
    se_new = s * sqrt(1 + 1 / n + (x0 - mean_x) ** 2 / sxx)    # plus the scatter of one new observation
    print(f"{x0:6} {pred:10.4f} {T_975 * se_mean:22.4f} {T_975 * se_new:22.4f}   [{pred - T_975 * se_new:.3f}, {pred + T_975 * se_new:.3f}]")
```

**Observed output (Python 3.13.14, standard library only):**

```text
line: y = 0.8800 + 0.9771 x, residual standard error s = 0.3778 (from 4 degrees of freedom)

 new x  prediction   half-width of 95% CI   half-width of 95% PI   95% PI
   3.5     4.3000                 0.4281                 1.1327   [3.167, 5.433]
     6     6.7429                 0.7590                 1.2945   [5.448, 8.037]
     9     9.6743                 1.4437                 1.7844   [7.890, 11.459]
```

What to notice:

- **At $x = 3.5$ the prediction interval is 2.6 times as wide as the confidence interval** (half-widths 1.1327 and 0.4281).
- **Both widen away from the data.** At $x = 9$, outside the data, the confidence half-width is 1.4437 and the prediction half-width 1.7844, because the distance term has taken over.

## 5. Correlated Columns on Real Data (Hands-on)

The diabetes data of scikit-learn has 442 patients with ten columns, among them two blood measurements, `s1` (total cholesterol) and `s2` (LDL cholesterol), with a correlation of 0.897. (scikit-learn's version of the columns is mean-centred and scaled so that each column's sum of squares is 1, which is why the coefficients below are in the hundreds.) The first program computes the VIF of every column by hand (regress the column on the others) and checks it against statsmodels.

```python
"""Variance inflation factors of the 10 columns of the diabetes data (442 patients), by hand and with statsmodels."""
import sys
import numpy as np
import pandas as pd
import sklearn
import statsmodels
import statsmodels.api as sm
from sklearn.datasets import load_diabetes
from statsmodels.stats.outliers_influence import variance_inflation_factor

print("python", sys.version.split()[0], " numpy", np.__version__, " pandas", pd.__version__, " scikit-learn", sklearn.__version__, " statsmodels", statsmodels.__version__)
X = load_diabetes(as_frame=True).data
print(f"{X.shape[0]} patients, columns: {', '.join(X.columns)}")
print(f"correlation of s1 (total cholesterol) with s2 (LDL cholesterol): {X['s1'].corr(X['s2']):.3f}\n")


def vif_by_hand(frame, name):
    """Regress one column on all the others, and return 1 / (1 - R^2) of that regression."""
    others = sm.add_constant(frame.drop(columns=name))
    r2 = sm.OLS(frame[name], others).fit().rsquared
    return 1 / (1 - r2), r2


check = sm.add_constant(X)
print("column   R^2 of column on the others   VIF by hand   VIF from statsmodels")
for i, name in enumerate(X.columns):
    by_hand, r2 = vif_by_hand(X, name)
    print(f"{name:6s} {r2:27.3f} {by_hand:13.1f} {variance_inflation_factor(check.to_numpy(), i + 1):20.1f}")

print("\nthe same table after dropping s1 and s2:")
smaller = X.drop(columns=["s1", "s2"])
for name in smaller.columns:
    print(f"{name:6s} {vif_by_hand(smaller, name)[0]:6.1f}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, pandas 3.1.2, scikit-learn 1.10.0, statsmodels 0.15.0):**

```text
python 3.13.14  numpy 2.6.0  pandas 3.1.2  scikit-learn 1.10.0  statsmodels 0.15.0
442 patients, columns: age, sex, bmi, bp, s1, s2, s3, s4, s5, s6
correlation of s1 (total cholesterol) with s2 (LDL cholesterol): 0.897

column   R^2 of column on the others   VIF by hand   VIF from statsmodels
age                          0.179           1.2                  1.2
sex                          0.218           1.3                  1.3
bmi                          0.338           1.5                  1.5
bp                           0.315           1.5                  1.5
s1                           0.983          59.2                 59.2
s2                           0.974          39.2                 39.2
s3                           0.935          15.4                 15.4
s4                           0.888           8.9                  8.9
s5                           0.901          10.1                 10.1
s6                           0.326           1.5                  1.5

the same table after dropping s1 and s2:
age       1.2
sex       1.3
bmi       1.5
bp        1.5
s3        2.4
s4        3.2
s5        2.0
s6        1.5
```

What to notice:

- **The hand value and statsmodels agree to one decimal** for every column.
- **Five columns have a VIF above 5:** `s1` at 59.2, `s2` at 39.2, `s3` at 15.4, `s5` at 10.1 and `s4` at 8.9. The cholesterol measurements are largely explained by each other and by the other blood columns. The other five stay at or below 1.5.
- **VIF depends on which columns are in the model.** After dropping `s1` and `s2`, the largest is 3.2 (`s4`): the overlap was mostly between those two.

Now the effect on a coefficient. The program below refits the model on 1,000 resamples of the 442 patients (drawn with replacement) and records each coefficient, then does it again without `s1` and `s2`.

```python
"""Coefficients swing between resamples when columns are correlated: 1,000 bootstrap refits of the diabetes data, with and without s1 and s2."""
import sys
import numpy as np
import pandas as pd
import sklearn
from sklearn.datasets import load_diabetes
from sklearn.linear_model import LinearRegression
from sklearn.model_selection import cross_val_score

print("python", sys.version.split()[0], " numpy", np.__version__, " pandas", pd.__version__, " scikit-learn", sklearn.__version__)
X, y = load_diabetes(return_X_y=True, as_frame=True)
rng = np.random.default_rng(0)
draws = [rng.integers(0, len(y), len(y)) for _ in range(1000)]     # 1,000 resamples of the 442 rows, with replacement


def bootstrap_coefficients(columns):
    rows = []
    for idx in draws:
        rows.append(LinearRegression().fit(X.iloc[idx][columns], y.iloc[idx]).coef_)
    return pd.DataFrame(rows, columns=columns)


everything = bootstrap_coefficients(list(X.columns))
print("\nall 10 columns: coefficient over 1,000 resamples")
print("column   mean    std     5th to 95th percentile        share of resamples with a positive sign")
for name in X.columns:
    c = everything[name]
    print(f"{name:6s} {c.mean():7.1f} {c.std():6.1f}    [{c.quantile(0.05):8.1f}, {c.quantile(0.95):8.1f}]   {(c > 0).mean():38.0%}")

print("\nstandard deviation of each coefficient across resamples, all 10 columns against 8 columns (s1 and s2 left out)")
fewer = bootstrap_coefficients([c for c in X.columns if c not in ("s1", "s2")])
for name in fewer.columns:
    print(f"{name:6s} {everything[name].std():6.1f} -> {fewer[name].std():6.1f}")

print("\ncross-validated R^2 (5 folds, mean), which is what the predictions are worth:")
for label, cols in (("all 10 columns", list(X.columns)), ("without s1 and s2", list(fewer.columns))):
    scores = cross_val_score(LinearRegression(), X[cols], y, cv=5, scoring="r2")
    print(f"{label:18s} {scores.mean():.3f}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, pandas 3.1.2, scikit-learn 1.10.0):**

```text
python 3.13.14  numpy 2.6.0  pandas 3.1.2  scikit-learn 1.10.0

all 10 columns: coefficient over 1,000 resamples
column   mean    std     5th to 95th percentile        share of resamples with a positive sign
age      -11.9   57.3    [  -106.5,     78.8]                                      44%
sex     -237.2   59.2    [  -333.0,   -139.4]                                       0%
bmi      518.8   65.8    [   410.4,    627.4]                                     100%
bp       324.4   66.7    [   211.4,    432.3]                                     100%
s1      -786.6  422.2    [ -1441.8,    -71.3]                                       4%
s2       467.4  336.8    [  -110.0,    997.8]                                      92%
s3       101.9  211.6    [  -255.5,    423.7]                                      69%
s4       181.2  158.9    [   -73.8,    433.6]                                      87%
s5       752.6  170.7    [   474.1,   1024.2]                                     100%
s6        67.1   64.6    [   -38.2,    171.3]                                      86%

standard deviation of each coefficient across resamples, all 10 columns against 8 columns (s1 and s2 left out)
age      57.3 ->   56.2
sex      59.2 ->   59.7
bmi      65.8 ->   67.3
bp       66.7 ->   66.9
s3      211.6 ->   79.3
s4      158.9 ->  102.0
s5      170.7 ->   83.2
s6       64.6 ->   65.2

cross-validated R^2 (5 folds, mean), which is what the predictions are worth:
all 10 columns     0.482
without s1 and s2  0.479
```

![For each of the 10 columns of the diabetes data, a bar from the 5th to the 95th percentile of its coefficient over 1,000 bootstrap refits. The columns with a variance inflation factor above 5 (s1, s2, s3, s4, s5) have long bars; s1 and s2 reach across zero or nearly so. The columns with a factor near 1 (bmi, bp, sex, s6, age) have short bars.](images/coefficient-swing.svg)

*Each bar is the middle 90% of one coefficient over 1,000 refits. The amber columns have a VIF above 5.*

What to notice:

- **The coefficient of `s2` is positive in 92% of resamples and negative in the other 8%,** and the coefficient of `s1` is negative in 96%. Their standard deviations across resamples are 336.8 and 422.2, against 65.8 for `bmi`. A reader who looked at one fit would read a story about which cholesterol matters, and a different resample would tell another.
- **Removing `s1` and `s2` shrinks other columns' swing too:** `s3` from 211.6 to 79.3 and `s5` from 170.7 to 83.2. The columns that were sharing credit with them were blurred as well.
- **The predictions did not care.** The cross-validated R squared (5 folds) is 0.482 with all ten columns and 0.479 without `s1` and `s2`. Correlated columns damage the reading of coefficients, not the usefulness of the model as a predictor.
- **Cures, in the order to try them:** nothing, if you only predict; drop or average one of a pair if you must read coefficients; or keep them all and use a penalty, which trades a little bias for much less swing ([regularization](../03-regularization-ridge-lasso-and-elasticnet/README.md), where the same blur appears in the Longley data).

**Try it.** *Predict:* if you drop only `s1` (not `s2`), will the swing of `s2` go up, go down or stay the same? *Run:* change the exclusion list in `swing.py` to `("s1",)`. *Explain:* what does your answer say about the pair?

<details><summary>Answer</summary>

The swing of `s2` falls from 336.8 to 90.1. `s2` was blurred by its overlap with `s1`; with `s1` gone it has no near-copy left. The pair is the problem, not either member, and dropping either one removes the overlap (the cross-validated R squared with only `s1` removed was 0.478).

</details>

## 6. Prediction Intervals Checked Two Ways (Hands-on)

First, do the formulas agree with a library? The check program refits the six points of section 4 in statsmodels and also asks SciPy for the t value.

```python
"""Check the hand numbers of the interval program with NumPy, SciPy and statsmodels."""
import sys
import numpy as np
import scipy
import statsmodels
import statsmodels.api as sm
from scipy import stats

print("python", sys.version.split()[0], " numpy", np.__version__, " scipy", scipy.__version__, " statsmodels", statsmodels.__version__)
print(f"t(0.975, df=4) = {stats.t.ppf(0.975, 4):.4f}  (the hand program used 2.776)")

x = np.array([1, 2, 3, 4, 5, 6.0])
y = np.array([1.8, 3.1, 3.4, 5.2, 5.4, 6.9])
fit = sm.OLS(y, sm.add_constant(x)).fit()
new = sm.add_constant(np.array([3.5, 6.0, 9.0]), has_constant="add")
frame = fit.get_prediction(new).summary_frame(alpha=0.05)
print("\nstatsmodels get_prediction, 95%:")
print(frame[["mean", "mean_ci_lower", "mean_ci_upper", "obs_ci_lower", "obs_ci_upper"]].round(3).to_string())
print(f"half-width of the CI and of the PI at x = 3.5: {(frame['mean_ci_upper'][0] - frame['mean'][0]):.4f} and {(frame['obs_ci_upper'][0] - frame['mean'][0]):.4f}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, SciPy 1.18.1, statsmodels 0.15.0):**

```text
python 3.13.14  numpy 2.6.0  scipy 1.18.1  statsmodels 0.15.0
t(0.975, df=4) = 2.7764  (the hand program used 2.776)

statsmodels get_prediction, 95%:
    mean  mean_ci_lower  mean_ci_upper  obs_ci_lower  obs_ci_upper
0  4.300          3.872          4.728         3.167         5.433
1  6.743          5.984          7.502         5.448         8.038
2  9.674          8.230         11.118         7.890        11.459
half-width of the CI and of the PI at x = 3.5: 0.4282 and 1.1329
```

The intervals match the hand numbers (the small differences at the third decimal are the hand t of 2.776 against the exact 2.7764). The columns `mean_ci_*` are the confidence interval and `obs_ci_*` the prediction interval: the names are a common source of the mistake in section 7.

**By simulation, where the truth is known.** The next program draws 20 rows from $y = 2 + 3x + \text{noise}$ (noise standard deviation 2), fits a line, builds both 95% intervals at a new x, and draws one fresh observation to test them. It repeats 20,000 times, at the middle of the data ($x_0 = 5$) and outside it ($x_0 = 12$).

```python
"""Do the intervals cover what they claim? A simulation where the true line is known: y = 2 + 3x + noise (standard deviation 2), 20 training rows."""
import sys
import numpy as np
import scipy
from scipy import stats

print("python", sys.version.split()[0], " numpy", np.__version__, " scipy", scipy.__version__)
rng = np.random.default_rng(0)
n, repeats, level = 20, 20_000, 0.95
t_value = stats.t.ppf(0.5 + level / 2, n - 2)
results = {x0: {"CI holds the true line": 0, "PI holds a new y": 0, "CI holds a new y": 0, "PI width": 0.0, "CI width": 0.0} for x0 in (5.0, 12.0)}

for _ in range(repeats):
    x = rng.uniform(0, 10, n)
    y = 2 + 3 * x + rng.normal(0, 2, n)
    slope, intercept = np.polyfit(x, y, 1)
    resid = y - (intercept + slope * x)
    s = np.sqrt(resid @ resid / (n - 2))
    sxx = ((x - x.mean()) ** 2).sum()
    for x0, tally in results.items():
        centre = intercept + slope * x0
        half_mean = t_value * s * np.sqrt(1 / n + (x0 - x.mean()) ** 2 / sxx)
        half_new = t_value * s * np.sqrt(1 + 1 / n + (x0 - x.mean()) ** 2 / sxx)
        new_y = 2 + 3 * x0 + rng.normal(0, 2)                     # one fresh observation at x0
        tally["CI holds the true line"] += abs(centre - (2 + 3 * x0)) <= half_mean
        tally["PI holds a new y"] += abs(centre - new_y) <= half_new
        tally["CI holds a new y"] += abs(centre - new_y) <= half_mean
        tally["PI width"] += 2 * half_new
        tally["CI width"] += 2 * half_mean

print(f"{repeats:,} repeats, 95% intervals; the training x values lie in 0 to 10, so x0 = 5 is the middle and x0 = 12 is outside\n")
print("new x   CI holds the true line   PI holds a new y   CI holds a new y   mean CI width   mean PI width")
for x0, tally in results.items():
    print(f"{x0:5.1f} {tally['CI holds the true line'] / repeats:22.3f} {tally['PI holds a new y'] / repeats:18.3f} {tally['CI holds a new y'] / repeats:18.3f}"
          f" {tally['CI width'] / repeats:15.2f} {tally['PI width'] / repeats:15.2f}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, SciPy 1.18.1):**

```text
python 3.13.14  numpy 2.6.0  scipy 1.18.1
20,000 repeats, 95% intervals; the training x values lie in 0 to 10, so x0 = 5 is the middle and x0 = 12 is outside

new x   CI holds the true line   PI holds a new y   CI holds a new y   mean CI width   mean PI width
  5.0                  0.951              0.952              0.362            1.91            8.51
 12.0                  0.950              0.949              0.711            5.05            9.72
```

What to notice:

- **Both intervals do what they claim, for the question they answer.** The confidence interval holds the true line 0.951 and 0.950 of the time, and the prediction interval holds a new observation 0.952 and 0.949.
- **A confidence interval is not a range for new rows.** It holds a fresh observation only 0.362 of the time in the middle, and 0.711 at $x_0 = 12$ (where it is wider, but only because of the distance term).
- **The prediction interval costs width:** 8.51 against 1.91 in the middle.

**On real held-out rows.** The simulation had a true line; real data do not. So fit on a random half of the diabetes patients, build 90% intervals for the other half, and count how many held-out patients fall inside. Repeat for 200 random halves.

```python
"""Coverage of 90% prediction intervals on held-out rows of real data: diabetes (a well-behaved fit), and wine proline (a funnel)."""
import sys
import numpy as np
import pandas as pd
import sklearn
import statsmodels
import statsmodels.api as sm
from sklearn.datasets import load_diabetes, load_wine
from sklearn.model_selection import train_test_split

print("python", sys.version.split()[0], " numpy", np.__version__, " pandas", pd.__version__, " scikit-learn", sklearn.__version__, " statsmodels", statsmodels.__version__)


def coverage(X, y, columns, transform=None, splits=200):
    """Fit on half of the rows, predict the other half, and record whether each held-out y lies inside the 90% PI and the 90% CI."""
    inside_pi, inside_ci, fitted_all = [], [], []
    for seed in range(splits):
        X_a, X_b, y_a, y_b = train_test_split(X[columns], y, test_size=0.5, random_state=seed)
        target = y_a if transform is None else np.log(y_a)
        fit = sm.OLS(target, sm.add_constant(X_a)).fit()
        frame = fit.get_prediction(sm.add_constant(X_b, has_constant="add")).summary_frame(alpha=0.10)
        lo_pi, hi_pi, lo_ci, hi_ci, mid = (frame[c].to_numpy() for c in ("obs_ci_lower", "obs_ci_upper", "mean_ci_lower", "mean_ci_upper", "mean"))
        if transform is not None:
            lo_pi, hi_pi, lo_ci, hi_ci, mid = (np.exp(v) for v in (lo_pi, hi_pi, lo_ci, hi_ci, mid))
        inside_pi.append((y_b.to_numpy() >= lo_pi) & (y_b.to_numpy() <= hi_pi))
        inside_ci.append((y_b.to_numpy() >= lo_ci) & (y_b.to_numpy() <= hi_ci))
        fitted_all.append(mid)
    return np.concatenate(inside_pi), np.concatenate(inside_ci), np.concatenate(fitted_all)


X, y = load_diabetes(return_X_y=True, as_frame=True)
pi, ci, _ = coverage(X, y, ["bmi", "bp", "s5"])
print(f"\ndiabetes, target ~ bmi + bp + s5, 200 random half splits (221 held-out patients each), nominal 90%")
print(f"  the 90% prediction interval holds {pi.mean():.3f} of the held-out patients")
print(f"  the 90% confidence interval for the mean holds {ci.mean():.3f} of them")

wine = load_wine(as_frame=True).frame
for label, transform in (("proline on alcohol", None), ("log(proline) on alcohol, intervals converted back", "log")):
    pi, ci, mid = coverage(wine, wine["proline"], ["alcohol"], transform)
    third = pd.qcut(mid, 3, labels=["low", "middle", "high"])
    by_third = pd.Series(pi).groupby(third, observed=True).mean()
    print(f"\nwine, {label}, 200 random half splits (89 held-out wines each), nominal 90%")
    print(f"  prediction interval coverage overall {pi.mean():.3f}; by third of the predicted value: "
          + "  ".join(f"{k} {v:.3f}" for k, v in by_third.items()))
```

**Observed output (Python 3.13.14, NumPy 2.6.0, pandas 3.1.2, scikit-learn 1.10.0, statsmodels 0.15.0):**

```text
python 3.13.14  numpy 2.6.0  pandas 3.1.2  scikit-learn 1.10.0  statsmodels 0.15.0

diabetes, target ~ bmi + bp + s5, 200 random half splits (221 held-out patients each), nominal 90%
  the 90% prediction interval holds 0.901 of the held-out patients
  the 90% confidence interval for the mean holds 0.139 of them

wine, proline on alcohol, 200 random half splits (89 held-out wines each), nominal 90%
  prediction interval coverage overall 0.910; by third of the predicted value: low 0.991  middle 0.945  high 0.795

wine, log(proline) on alcohol, intervals converted back, 200 random half splits (89 held-out wines each), nominal 90%
  prediction interval coverage overall 0.916; by third of the predicted value: low 0.920  middle 0.922  high 0.905
```

![A scatter of 221 held-out diabetes patients (progression against scaled body-mass index) with a fitted line from a different 221 patients. A narrow band is the 90 percent confidence interval for the line; it holds 11% of the held-out points. A wide band is the 90 percent prediction interval for a new patient; it holds 90%.](images/ci-and-pi-bands.svg)

*One half-split of the diabetes data with one column. The narrow blue band is where the line might be; the wide amber band is where a new patient might fall.*

What to notice:

- **On diabetes, the 90% prediction interval holds 0.901** of held-out patients: a good match, with three well-behaved columns (`bmi`, `bp`, `s5`). The confidence interval for the mean holds 0.139.
- **On the funnel data the average hides a split.** For proline on alcohol the overall coverage is 0.910, but by third of the predicted value it is 0.991 for the low third and 0.795 for the high third: too generous where the wines are quiet and too optimistic where they are noisy.
- **After the log the coverage is even:** 0.920, 0.922 and 0.905 by third. (The intervals were built on the log scale and converted back with the exponential.)

**Try it.** *Predict:* if you repeated the diabetes experiment with all ten columns (VIFs up to 59), would the prediction interval's coverage move? *Run:* replace the list `["bmi", "bp", "s5"]` in the call by `list(X.columns)`. *Explain:* why is the answer not alarming, given section 5?

<details><summary>Answer</summary>

The prediction interval's coverage was 0.899, against 0.901 with three columns. The interval is built from the residual standard error and the position of the new row, and the formula already pays for blurred coefficients through its distance term, so a correct interval stays near its level whatever the VIFs. (The confidence interval's coverage changed, from 0.139 to 0.270, because it measures a different thing: how often the line's band happens to hold a new patient.)

</details>

## 7. Common Mistakes and How to Fix Them (Hands-on)

**1. Trusting R squared.** The GDP line has R squared 0.9692 and a U in its residuals (section 2). Fix: plot the residuals against the fitted values before you read any summary number.

**2. Quoting a confidence interval as a range for the next row.** The simulation's confidence interval held a fresh observation 0.362 of the time (section 6), and on the diabetes data 0.139 at a 90% level. In statsmodels the columns `mean_ci_lower` and `mean_ci_upper` are the confidence interval; the prediction interval is `obs_ci_lower` and `obs_ci_upper`. Fix: if the question is about one new case, use the `obs` columns.

**3. Deleting the point that does not fit.** Including day 21 gives a water-temperature coefficient of +1.295 where the other 20 days give +0.817 (section 2). Removing it makes the fit look better, which is the reason to be careful. Fix: find out what the row is, report the fit with and without it, and never drop a row only because of its residual.

**4. Dropping columns to "improve" the model because the VIF is high.** The cross-validated R squared was 0.482 with all ten columns and 0.479 without two of them. Fix: ask what the model is for. For prediction a high VIF costs nothing measurable here; for reading coefficients, drop or combine one of the pair, or use a penalty.

**5. Using one interval width for every row.** On the funnel data the 90% interval held 0.991 of the low-level wines and 0.795 of the high-level ones. Fix: look at coverage by region of the predicted value, and fix the funnel (the log, or a weighted fit) before quoting intervals.

**6. Using these intervals on a time series.** The GDP residuals have a Durbin-Watson value of 0.058 after the log (section 2), which means successive errors are not independent, and the formulas assume they are. Fix: use a time-series model for time series (the [forecasting track](../../07-time-series-forecasting/00-time-series-anatomy-trend-seasonality-stationarity/README.md) starts there).

**7. Reading an interval outside the range of the data as a fact.** At $x_0 = 12$ the simulation's intervals were wider than in the middle (9.72 against 8.51) and still held 0.949 of new rows, but only because the true relationship in the simulation really is a straight line. The formula cannot know that a real relationship bends beyond the data. Fix: say "if the line continues" next to every extrapolated interval.

## Practice (Hands-on, then Advanced)

Nine exercises, then interview questions. The advanced practice at the end needs sections 8 to 10. Try each exercise before you open its answer.

**Conceptual**

<details><summary><strong>1. A residual plot shows a clear U. What does that mean, and what are two things to try?</strong></summary>

The line has the wrong shape: the fitted values are too high at both ends and too low in the middle (or the reverse). Two things to try: transform the target or a column (the log fixed the GDP curve in section 2), or add a squared term. Collecting more data does not help, because the model would only fit the wrong shape more precisely.

</details>

<details><summary><strong>2. Why is a prediction interval always wider than the confidence interval at the same level and the same x?</strong></summary>

The confidence interval covers only the uncertainty about where the line is. The prediction interval adds the scatter of one new observation around the line, the extra 1 under the square root. In the lesson's six-point table the half-widths at $x = 3.5$ are 0.4281 and 1.1327.

</details>

<details><summary><strong>3. True or false: a column with a VIF of 59 makes the model predict worse on new rows.</strong></summary>

False. With `s1` at 59.2, the 5-fold cross-validated R squared was 0.482; without `s1` and `s2` it was 0.479. A high VIF makes the coefficient of that column unstable (its standard deviation across 1,000 resamples was 422.2), not the predictions.

</details>

**Numerical**

<details><summary><strong>4. Two columns have a correlation of 0.8. Compute the VIF and say how much larger than usual the standard error of each coefficient is.</strong></summary>

$\text{VIF} = 1/(1 - 0.8^2) = 1/0.36 = 2.778$, and the standard error is $\sqrt{2.778} = 1.667$ times what it would be for uncorrelated columns. The program in the solution of exercise 6 prints both.

</details>

<details><summary><strong>5. A line fitted to 10 rows has $s = 2.0$, $\bar x = 5$ and $S_{xx} = 40$. With $t = 2.306$ (8 degrees of freedom), find the 95% confidence and prediction half-widths at $x_0 = 5$.</strong></summary>

At $x_0 = \bar x$ the distance term is zero. Confidence: $2.306 \times 2.0 \times \sqrt{1/10} = 1.458$. Prediction: $2.306 \times 2.0 \times \sqrt{1 + 1/10} = 4.837$. The prediction interval is 3.32 times as wide. The same program prints both.

</details>

**Implementation and debugging**

**6.** The function below is meant to give the 95% prediction interval at $x = 3.5$ for the six-point table of section 4, which the lesson says is [3.167, 5.433]. It prints [3.872, 4.728]. Find the bug and fix it.

```python
"""Exercise 6: a prediction interval that is too narrow. Standard library only.

Constructed table from the lesson: y = 0.8800 + 0.9771 x, s = 0.3778, n = 6, mean of x = 3.5, Sxx = 17.5, t = 2.776 (4 degrees of freedom).
At x = 3.5 the lesson's prediction interval is [3.167, 5.433].
"""
from math import sqrt

n, mean_x, sxx, s, t = 6, 3.5, 17.5, 0.3778, 2.776
intercept, slope = 0.8800, 0.9771


def prediction_interval(x0):
    centre = intercept + slope * x0
    half = t * s * sqrt(1 / n + (x0 - mean_x) ** 2 / sxx)
    return centre - half, centre + half


low, high = prediction_interval(3.5)
print(f"prediction interval at x = 3.5: [{low:.3f}, {high:.3f}]   (the lesson says [3.167, 5.433])")
```

```text
prediction interval at x = 3.5: [3.872, 4.728]   (the lesson says [3.167, 5.433])
```

<details><summary>Solution</summary>

The square root is missing the 1: the function computes the confidence interval and calls it a prediction interval. The fix is `sqrt(1 + 1 / n + (x0 - mean_x) ** 2 / sxx)`. The program below applies it, and also holds the answers to exercises 4, 5 and 7.

```python
"""Answers to the numerical and implementation exercises. Standard library only, so it runs in the page."""
from math import sqrt

# Exercise 4: two features with correlation 0.8.
r = 0.8
vif = 1 / (1 - r * r)
print(f"exercise 4: VIF = 1 / (1 - {r}^2) = {vif:.3f}; the standard error is {sqrt(vif):.3f} times what it would be with uncorrelated columns")

# Exercise 5: s = 2.0, n = 10, mean of x = 5, Sxx = 40, new x = 5, t = 2.306 (8 degrees of freedom).
s, n, sxx, t, x0, mean_x = 2.0, 10, 40.0, 2.306, 5.0, 5.0
half_ci = t * s * sqrt(1 / n + (x0 - mean_x) ** 2 / sxx)
half_pi = t * s * sqrt(1 + 1 / n + (x0 - mean_x) ** 2 / sxx)
print(f"exercise 5: confidence half-width {half_ci:.3f}, prediction half-width {half_pi:.3f}, ratio {half_pi / half_ci:.2f}")

# Exercise 6: the fixed function. The bug was a missing 1 under the square root.
intercept, slope, mean_x, sxx, s, t, n = 0.8800, 0.9771, 3.5, 17.5, 0.3778, 2.776, 6


def prediction_interval(x0):
    centre = intercept + slope * x0
    half = t * s * sqrt(1 + 1 / n + (x0 - mean_x) ** 2 / sxx)     # the 1 is the noise of the new observation itself
    return centre - half, centre + half


low, high = prediction_interval(3.5)
print(f"exercise 6: prediction interval at x = 3.5: [{low:.3f}, {high:.3f}]")


# Exercise 7: count how often the sign of the residuals changes along x.
def sign_changes(residuals):
    signs = [r > 0 for r in residuals]
    return sum(a != b for a, b in zip(signs, signs[1:]))


arch = [-1.6667, 0.3333, 1.3333, 1.3333, 0.3333, -1.6667]
scattered = [0.4, -0.3, 0.2, -0.5, 0.6, -0.4]
print(f"exercise 7: sign changes, arch {sign_changes(arch)} of {len(arch) - 1} possible; scattered {sign_changes(scattered)} of {len(scattered) - 1}")
```

```text
exercise 4: VIF = 1 / (1 - 0.8^2) = 2.778; the standard error is 1.667 times what it would be with uncorrelated columns
exercise 5: confidence half-width 1.458, prediction half-width 4.837, ratio 3.32
exercise 6: prediction interval at x = 3.5: [3.167, 5.433]
exercise 7: sign changes, arch 2 of 5 possible; scattered 5 of 5
```

</details>

**7.** Write `sign_changes(residuals)`, which counts how many times the sign of the residual changes from one row to the next (rows in order of x), and use it on the arch of section 1 and on a scattered set. Why might a count help to spot a curve, and when would it fail?

<details><summary>Solution</summary>

The function is in the program of exercise 6's solution: it gives 2 of 5 possible changes for the arch (`-++++-`) and 5 of 5 for a scattered set. A curve gives long runs of one sign, hence few changes. It fails on a funnel or an outlier (signs can alternate while the size grows) and when there are few rows, as section 1's variant with `-+++--` showed.

</details>

**A decision**

<details><summary><strong>8. A constructed scenario, not a documented incident: a delivery service fits a line of delivery time against distance and wants to tell each customer a time window. A colleague proposes using the 95% interval from the regression summary. The residual plot is a funnel: longer trips vary more. What do you tell them?</strong></summary>

Use a prediction interval, not the confidence interval in the summary, because the customer cares about their own delivery and not about the average one. Then fix the funnel before quoting any window: with the spread growing with distance, a single-width interval will be too wide for short trips and too narrow for long ones (the wine data of section 6 went from 0.991 to 0.795 coverage). Try the log of the time, check coverage by distance band on held-out deliveries, and ship the version whose coverage is near the target in every band.

</details>

**An independent exercise**

**9.** On the diabetes data, regress progression on `bmi` and `s1`, then on `bmi`, `s1` and `s2`. For each model print the coefficient, its standard error and the VIF of `s1`. What changes, and why?

<details><summary>Solution</summary>

```python
"""Independent exercise: what does a correlated partner do to a coefficient? Diabetes data, target on bmi and s1, then on bmi, s1 and s2."""
import sys
import numpy as np
import sklearn
import statsmodels
import statsmodels.api as sm
from sklearn.datasets import load_diabetes
from statsmodels.stats.outliers_influence import variance_inflation_factor

print("python", sys.version.split()[0], " numpy", np.__version__, " scikit-learn", sklearn.__version__, " statsmodels", statsmodels.__version__)
X, y = load_diabetes(return_X_y=True, as_frame=True)
for columns in (["bmi", "s1"], ["bmi", "s1", "s2"]):
    design = sm.add_constant(X[columns])
    fit = sm.OLS(y, design).fit()
    vifs = [variance_inflation_factor(design.to_numpy(), i + 1) for i in range(len(columns))]
    print(f"\ncolumns {columns}: R^2 {fit.rsquared:.3f}")
    for name, v in zip(columns, vifs):
        print(f"  {name:4s} coefficient {fit.params[name]:8.1f}  standard error {fit.bse[name]:6.1f}  VIF {v:5.1f}")
```

```text
python 3.13.14  numpy 2.6.0  scikit-learn 1.10.0  statsmodels 0.15.0

columns ['bmi', 's1']: R^2 0.349
  bmi  coefficient    921.2  standard error   64.4  VIF   1.1
  s1   coefficient    113.2  standard error   64.4  VIF   1.1

columns ['bmi', 's1', 's2']: R^2 0.356
  bmi  coefficient    933.5  standard error   64.4  VIF   1.1
  s1   coefficient    387.9  standard error  140.4  VIF   5.1
  s2   coefficient   -309.8  standard error  140.8  VIF   5.1
```

Adding `s2` raised the VIF of `s1` from 1.1 to 5.1, moved its coefficient from 113.2 to 387.9 and more than doubled its standard error (64.4 to 140.4), while R squared moved only from 0.349 to 0.356. The coefficient of `bmi` hardly changed (921.2 to 933.5) because `bmi` is not correlated with the new column. The pair `s1` and `s2` now share credit, and the model cannot say how to split it.

</details>

### Interview questions

**Beginner**

> [!interview]
> What is a residual, and what do you look for in a plot of residuals against fitted values?

<details><summary>What a strong answer covers</summary>

- A residual is observed minus fitted. The plot should be an even horizontal band around zero with no shape.
- A U or an arch means the wrong shape (a curve), a widening band means the error grows with the level (a funnel), and a lone point far away is an outlier. Give the cure for each: change the shape, transform the target, inspect the row.

</details>

> [!interview]
> What is the difference between a confidence interval and a prediction interval for a regression?

<details><summary>What a strong answer covers</summary>

- The confidence interval is about the mean response at a given x (where the line is); the prediction interval is about one new observation (where a point will fall) and adds the scatter of that observation, so it is wider.
- Numbers from the lesson: at $x = 3.5$ half-widths 0.4281 and 1.1327; held-out coverage of 0.901 for the prediction interval against 0.139 for the confidence interval on diabetes.

</details>

> [!interview]
> What is multicollinearity and why does it matter?

<details><summary>What a strong answer covers</summary>

- Two or more columns carry nearly the same signal. The model fits and predicts well, but the coefficients are imprecise and unstable: the coefficient of `s2` flipped sign in 8% of resamples.
- It matters when you interpret coefficients; for prediction alone it did not change the cross-validated R squared (0.482 against 0.479).

</details>

**Intermediate**

> [!interview]
> A colleague says "the VIF of this column is 59, drop it". How do you reply?

<details><summary>What a strong answer covers</summary>

- Ask what the model is for. For predictions, a high VIF is not a problem in itself; for coefficient interpretation it is, and dropping one of a correlated pair, averaging them or using ridge all trade something.
- VIF depends on which other columns are in the model (after dropping `s1` and `s2` the largest was 3.2), so drop one and recompute rather than removing every column over a threshold at once.

</details>

> [!interview]
> Your 95% prediction intervals cover only 80% of the rows in the next month's data. List the causes you would check.

<details><summary>What a strong answer covers</summary>

- A funnel (coverage varies by region: 0.991 to 0.795 on the wine data), a curve the model does not capture, serial dependence between rows (Durbin-Watson 0.058 on the GDP series), a shift between the training data and the new data, and extrapolation beyond the range of the columns.
- How to check: coverage by band of the predicted value, residual plot on the new data, and the range of each column against training.

</details>

> [!interview]
> Why does collecting more data not shrink a prediction interval to zero, even though it shrinks a confidence interval?

<details><summary>What a strong answer covers</summary>

- The confidence half-width is proportional to $1/\sqrt{n}$ at the centre; the prediction half-width contains the noise of one new observation, the 1 under the square root, which more rows do not remove.
- In the lesson's formula-only table, at $n = 100{,}000$ the confidence half-width is 0.012 and the prediction half-width 3.920, which is the floor of $1.96\,s$.

</details>

### Advanced practice

<details><summary><strong>Drill 1. (Advanced) Derive the variance of the prediction error $y_0 - \hat y_0$ for a new row $x_0$ in ordinary least squares with independent errors of variance $\sigma^2$.</strong></summary>

Write $y_0 = x_0^\top \beta + \varepsilon_0$ and $\hat y_0 = x_0^\top \hat\beta$. The error is $\varepsilon_0 - x_0^\top(\hat\beta - \beta)$. The new error $\varepsilon_0$ is independent of $\hat\beta$ (which depends only on the training errors), so the variances add: $\sigma^2 + x_0^\top \text{Var}(\hat\beta)\,x_0 = \sigma^2\left(1 + x_0^\top (X^\top X)^{-1} x_0\right)$. For a line with an intercept, $x_0^\top (X^\top X)^{-1} x_0 = 1/n + (x_0 - \bar x)^2/S_{xx}$, which is section 4's formula once $\sigma$ is replaced by $s$ and the normal quantile by the t quantile with $n-2$ degrees of freedom.

</details>

<details><summary><strong>Drill 2. (Advanced) Show that the VIF of column $j$ is the $j$-th diagonal entry of the inverse of the correlation matrix.</strong></summary>

Standardise the columns so that the Gram matrix is the correlation matrix $R$ (times $n$). The $(j,j)$ entry of $R^{-1}$ is, by the block-inverse formula, $1/(R_{jj} - r_j^\top R_{-j}^{-1} r_j)$, and the quantity $r_j^\top R_{-j}^{-1} r_j$ is the R squared of regressing column $j$ on the others, so the entry is $1/(1 - R_j^2)$. Section 10's program checks the equality numerically on the diabetes columns.

</details>

<details><summary><strong>Drill 3. (Advanced) How do you get the externally studentized residual of a row without refitting the model with the row left out?</strong></summary>

The variance estimate with row $i$ deleted satisfies $(n-p-1)\,s_{(i)}^2 = (n-p)\,s^2 - e_i^2/(1-h_{ii})$, where $e_i$ is the residual and $h_{ii}$ the leverage. Then $t_i = e_i/\big(s_{(i)}\sqrt{1-h_{ii}}\big)$. Section 8 does it for day 21 and compares the shortcut with a real refit (2.569 both ways).

</details>

## 8. Studentized Residuals and Cook's Distance (Advanced)

A raw residual is a poor measure of "surprising" because residuals do not have the same spread. The fitted value of row $i$ is a weighted sum of all the $y$ values, with weight $h_{ii}$ on its own ([leverage](../00-ordinary-least-squares-and-normal-equation/README.md), from the hat matrix), so a row with high leverage drags the line towards itself and leaves a smaller residual. The variance of the $i$-th residual is $\sigma^2(1 - h_{ii})$, so the **internally studentized residual** divides by an estimate of that: $e_i/\big(s\sqrt{1-h_{ii}}\big)$. The **externally** studentized one estimates $\sigma$ without row $i$, so that a huge outlier cannot inflate the denominator and hide itself. The program computes both for day 21 and compares the shortcut with a real refit.

```python
"""Standardised residuals by hand: day 21 of the stack-loss data, with the leverage and the two kinds of studentized residual."""
import sys
import numpy as np
import statsmodels
import statsmodels.api as sm
import statsmodels.datasets as datasets

print("python", sys.version.split()[0], " numpy", np.__version__, " statsmodels", statsmodels.__version__)
data = datasets.stackloss.load_pandas()
X = sm.add_constant(data.exog).to_numpy()
y = data.endog.to_numpy()
n, p = X.shape

hat = X @ np.linalg.inv(X.T @ X) @ X.T
h = np.diag(hat)
resid = y - hat @ y
s2 = resid @ resid / (n - p)
internal = resid / np.sqrt(s2 * (1 - h))                                   # uses the s of the fit that includes the point
s2_without = ((n - p) * s2 - resid ** 2 / (1 - h)) / (n - p - 1)           # the s^2 of the fit with the point left out, without refitting
external = resid / np.sqrt(s2_without * (1 - h))

i = 20
print(f"day {i + 1}: residual {resid[i]:.3f}, leverage {h[i]:.3f}, s = {np.sqrt(s2):.3f}")
print(f"  internally studentized: {resid[i]:.3f} / ({np.sqrt(s2):.3f} * sqrt(1 - {h[i]:.3f})) = {internal[i]:.3f}")
print(f"  s without the day, from the shortcut: {np.sqrt(s2_without[i]):.3f}; externally studentized = {external[i]:.3f}")

influence = sm.OLS(y, X).fit().get_influence()
print(f"  statsmodels says: internal {influence.resid_studentized_internal[i]:.3f}, external {influence.resid_studentized_external[i]:.3f}")

# The shortcut against the real refit.
keep = np.arange(n) != i
refit = sm.OLS(y[keep], X[keep]).fit()
print(f"  s from an actual refit without day 21: {np.sqrt(refit.scale):.3f}")
print(f"\nlargest |external| over all days: {np.abs(external).max():.3f}; the others are all below {np.sort(np.abs(external))[-2]:.3f}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, statsmodels 0.15.0):**

```text
python 3.13.14  numpy 2.6.0  statsmodels 0.15.0
day 21: residual -7.238, leverage 0.285, s = 3.243
  internally studentized: -7.238 / (3.243 * sqrt(1 - 0.285)) = -2.638
  s without the day, from the shortcut: 2.569; externally studentized = -3.330
  statsmodels says: internal -2.638, external -3.330
  s from an actual refit without day 21: 2.569

largest |external| over all days: 3.330; the others are all below 2.052
```

What to notice:

- **The hand numbers match statsmodels:** internal -2.638 and external -3.330 for day 21.
- **The external value is larger in size (3.330 against 2.638) because leaving day 21 out lowers $s$ from 3.243 to 2.569.** An outlier inflates the very scale that is used to judge it; the external version removes that.
- **The shortcut needs no refit:** the $s$ it gives (2.569) equals the one from an actual refit without day 21 (2.569).
- **Cook's distance combines size and leverage.** It is large when a row has both a large residual and the power to move the line; day 21 has leverage 0.285 (below the 0.381 rule of thumb) but a large residual, so its Cook's distance of 0.692 is from the residual.

## 9. Why the Prediction Interval Has a 1 and a Distance Term (Advanced)

Drill 1 of the practice derives the variance of the prediction error as $\sigma^2\left(1 + x_0^\top (X^\top X)^{-1} x_0\right)$. Two consequences can be run without any data. First, the 1: it does not depend on $n$, so the half-width cannot fall below $z \cdot s$. Second, the distance term grows with the square of the distance from $\bar x$ and shrinks with $S_{xx}$, so a wide spread of training x values gives a steadier line. The program uses only the formula (no random numbers), with $s = 2$, and 1.96 in place of the t value.

```python
"""More rows shrink the confidence interval but not the prediction interval. Standard library only, so it runs in the page.

Formula only (no random numbers): noise standard deviation s = 2, the training x values spread like a uniform on 0 to 10 (variance 100/12),
and the new x is the middle of the training x values. 1.96 stands in for the t value, which is close to it once n is large.
"""
from math import sqrt

s = 2.0
z = 1.96
var_x = 100 / 12

print("training rows n   CI half-width   PI half-width   PI / CI")
for n in (10, 100, 1_000, 10_000, 100_000):
    half_ci = z * s * sqrt(1 / n)
    half_pi = z * s * sqrt(1 + 1 / n)
    print(f"{n:15,d} {half_ci:15.3f} {half_pi:15.3f} {half_pi / half_ci:9.1f}")

print(f"\nthe floor: 1.96 * s = {z * s:.3f}. No amount of data brings the prediction interval below it, because a new observation carries its own noise.")

# Away from the middle, the interval widens with the squared distance from the mean of the training x values.
n = 10
sxx = n * var_x
print(f"\nn = {n}: distance of the new x from the training mean, and the PI half-width there")
for d in (0, 2, 4, 6, 10):
    print(f"{d:4d} {z * s * sqrt(1 + 1 / n + d * d / sxx):8.3f}")
```

**Observed output (Python 3.13.14, standard library only):**

```text
training rows n   CI half-width   PI half-width   PI / CI
             10           1.240           4.111       3.3
            100           0.392           3.940      10.0
          1,000           0.124           3.922      31.6
         10,000           0.039           3.920     100.0
        100,000           0.012           3.920     316.2

the floor: 1.96 * s = 3.920. No amount of data brings the prediction interval below it, because a new observation carries its own noise.

n = 10: distance of the new x from the training mean, and the PI half-width there
   0    4.111
   2    4.200
   4    4.456
   6    4.852
  10    5.945
```

What to notice:

- **The prediction half-width settles at 3.92, which is $1.96 \times 2$,** from 100 rows onwards: 3.940, 3.922, 3.920. The confidence half-width keeps falling as $1/\sqrt{n}$ (0.392, 0.124, 0.039). The ratio between them grows without limit.
- **Away from the middle the interval widens with the square of the distance.** With 10 rows it goes from 4.111 at the mean to 5.945 ten units away, where ten units is the full width of the training range.
- **The price of leverage:** a new row far from the training x values is the one the data know least about, and the formula says so.

## 10. The VIF Is a Matrix Inverse (Advanced)

Regressing every column on all the others is $d$ regressions. There is a shortcut: invert the correlation matrix once and read the diagonal (Drill 2). The same matrix says why the diabetes columns are in trouble: its smallest eigenvalue measures how nearly one combination of columns is flat.

```python
"""The variance inflation factors are the diagonal of the inverse of the correlation matrix, and they read the smallest eigenvalue's story."""
import sys
import numpy as np
import sklearn
from sklearn.datasets import load_diabetes

print("python", sys.version.split()[0], " numpy", np.__version__, " scikit-learn", sklearn.__version__)
data = load_diabetes()
R = np.corrcoef(data.data, rowvar=False)
names = data.feature_names
vif = np.diag(np.linalg.inv(R))
print("column   diagonal of inv(R)")
print("  ".join(f"{n}:{v:.1f}" for n, v in zip(names, vif)))

values, vectors = np.linalg.eigh(R)
print(f"\neigenvalues of the correlation matrix, smallest first: {np.round(values, 3)}")
print(f"they add to {values.sum():.1f}, the number of columns")
weights = vectors[:, 0]
print("the direction of the smallest eigenvalue (columns that nearly cancel each other):")
print("  ".join(f"{n}:{w:+.2f}" for n, w in zip(names, weights) if abs(w) > 0.1))
print(f"\ncondition number of R: {values[-1] / values[0]:.1f}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0):**

```text
python 3.13.14  numpy 2.6.0  scikit-learn 1.10.0
column   diagonal of inv(R)
age:1.2  sex:1.3  bmi:1.5  bp:1.5  s1:59.2  s2:39.2  s3:15.4  s4:8.9  s5:10.1  s6:1.5

eigenvalues of the correlation matrix, smallest first: [0.009 0.078 0.434 0.537 0.603 0.662 0.955 1.206 1.492 4.024]
they add to 10.0, the number of columns
the direction of the smallest eigenvalue (columns that nearly cancel each other):
s1:-0.71  s2:+0.56  s3:+0.32  s5:+0.26

condition number of R: 470.1
```

What to notice:

- **The diagonal of the inverse equals the hand VIFs** from section 5: 59.2, 39.2, 15.4, 8.9, 10.1 and so on, from one inversion.
- **The smallest eigenvalue is 0.009, against a total of 10.0.** One direction in the column space has almost no variance. The weights of that direction put the largest loadings on `s1` (-0.71) and `s2` (+0.56), with smaller ones on `s3` and `s5`: roughly "`s1` minus `s2`, plus a little of two others" is almost constant across patients, so the data cannot tell the coefficients of those columns apart.
- **The condition number of the correlation matrix is 470.1.** The [first lesson](../00-ordinary-least-squares-and-normal-equation/README.md) explains why a condition number is a worst-case warning and not a forecast of lost digits; here it is a summary of the same overlap the VIFs report.

## Cheat Sheet

> [!cheatsheet] Residuals, correlated columns and prediction intervals
> ### The moves
> - `fit = sm.OLS(y, sm.add_constant(X)).fit()`; plot `fit.resid` against `fit.fittedvalues`
> - `fit.get_influence()`: `.resid_studentized_external`, `.cooks_distance[0]`, `.hat_matrix_diag`
> - `variance_inflation_factor(design.to_numpy(), i)`, or `np.diag(np.linalg.inv(np.corrcoef(X, rowvar=False)))`
> - `fit.get_prediction(new).summary_frame(alpha=0.10)`: `mean_ci_*` is the confidence interval, `obs_ci_*` the prediction interval
>
> ### Decide
> - A U or an arch in the residuals: change the shape (log, a squared term).
> - A widening band: log the target or weight the fit, then check coverage by region.
> - One far point: look at the row, refit without it, report both.
> - A new case, one number wanted: prediction interval. The average case: confidence interval.
> - High VIF and only predicting: leave it. Reading coefficients: drop, combine or penalise.
>
> ### Numbers worth remembering
> - VIF of two columns with correlation $r$: $1/(1-r^2)$; standard error grows by its square root (0.9: 5.26 and 2.29).
> - Diabetes: VIF 59.2 for `s1`; coefficient of `s2` positive in 92% of 1,000 resamples; cross-validated R squared 0.482 against 0.479 without `s1` and `s2`.
> - A 90% prediction interval held 0.901 of held-out diabetes patients; the 90% confidence interval held 0.139.
> - GDP line: R squared 0.9692 with a U in the residuals; stack loss day 21: studentized -3.33, Cook's distance 0.692.
> - The prediction half-width cannot fall below $1.96\,s$ however many rows you add.
>
> ### Traps
> - A high R squared with a U in the residuals.
> - `mean_ci_*` quoted as a range for a new row.
> - Deleting an outlier because it hurts the fit.
> - One interval width for every row of a funnel (coverage 0.991 to 0.795).
> - Interval formulas on a time series (Durbin-Watson 0.058).
>
> ### Before you ship
> - [ ] Plot residuals against fitted values and read the shape.
> - [ ] Compute VIFs before reading any coefficient.
> - [ ] Measure the interval's coverage on held-out rows, by band of the prediction.
> - [ ] Say which interval you report, and the level.

## Further Reading and Sources

- [statsmodels: `OLSResults.get_prediction`](https://www.statsmodels.org/stable/generated/statsmodels.regression.linear_model.OLSResults.get_prediction.html): the page says the result "can on demand calculate confidence intervals and summary tables for the prediction of the mean and of new observations" (sections 4 and 6).
- [statsmodels: `variance_inflation_factor`](https://www.statsmodels.org/stable/generated/statsmodels.stats.outliers_influence.variance_inflation_factor.html): describes the VIF as the increase of the variance of the parameter estimates caused by adding a variable, and a measure of multicollinearity (section 5).
- [statsmodels: `OLSInfluence`](https://www.statsmodels.org/stable/generated/statsmodels.stats.outliers_influence.OLSInfluence.html): the Cook's distance and studentized residual attributes used in sections 2 and 8.
- [statsmodels: ordinary least squares example](https://www.statsmodels.org/stable/examples/notebooks/generated/ols.html): shows `summary_frame()["obs_ci_lower"]` for prediction intervals, and a Multicollinearity section on the Longley data and the condition number.
- [statsmodels: `durbin_watson`](https://www.statsmodels.org/stable/generated/statsmodels.stats.stattools.durbin_watson.html): the statistic is approximately 2(1 - r) for the sample autocorrelation r of the residuals, and 2 means no serial correlation (section 2).
- [statsmodels dataset: stack loss](https://www.statsmodels.org/stable/datasets/generated/stackloss.html): 21 days of a plant's oxidation of ammonia to nitric acid, from Brownlee (1965), public domain (section 2).
- [statsmodels dataset: macrodata](https://www.statsmodels.org/stable/datasets/generated/macrodata.html): the quarterly US data, 1959 Q1 to 2009 Q3, compiled from the Federal Reserve Bank of St. Louis (section 2).
- [scikit-learn toy datasets](https://scikit-learn.org/stable/datasets/toy_dataset.html): the diabetes data (columns mean-centred and scaled so that each column's sum of squares is 1) and the 178-wine data of sections 2, 5 and 6.

## Next

Continue to **[Regularization: Ridge, Lasso and ElasticNet](../03-regularization-ridge-lasso-and-elasticnet/README.md)**, which keeps correlated columns in the model and makes their coefficients stable by paying a small bias, the third cure listed in section 5.

[← Previous Module](../02-polynomial-features-and-model-complexity/README.md) | [Track Overview](../README.md) | [Next Module →](../03-regularization-ridge-lasso-and-elasticnet/README.md)
