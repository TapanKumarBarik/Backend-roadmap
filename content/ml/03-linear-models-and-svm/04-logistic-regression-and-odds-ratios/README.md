# Module 04: Logistic Regression, Log-Loss, and Odds Ratios

> **Prerequisites:** [Track 03, Module 03: Regularization](../03-regularization-ridge-lasso-and-elasticnet/README.md), [Module 01: Gradient Descent](../01-gradient-descent-for-linear-regression/README.md) and [Track 02, Module 07: Maximum Likelihood](../../02-math-for-machine-learning/07-maximum-likelihood-and-map-estimation/README.md)  
> **Estimated Time:** 100-120 minutes with the lab and the programs  
> **Target Audience:** ML engineers, data scientists and analysts who build or explain yes-or-no models, and anyone who has quoted an "odds ratio" without being sure what it multiplies

> [!TIP]
> **The Golden Rule of Logistic Regression:** **Model the log-odds as a linear function of the features, fit the weights by minimising log-loss, and read $e^{w}$ as the factor by which the odds change, never as a change in probability.** The probability comes out between 0 and 1 for any input, the loss is convex, and each weight keeps its meaning (holding the other features fixed). Three things go wrong in practice: the classes can be separated by a line (the weights never stop growing), the features are on very different scales (the solver stops early), and the input is outside the range the model was fitted on (the curve says something confident that nothing in the data checks).

---

## Why This Matters

A yes-or-no outcome needs a model whose output is a probability. A straight line fitted to zeros and ones gives numbers below 0 and above 1 and cannot say how sure it is. **Logistic regression** puts the straight line inside a sigmoid: the model is linear in the *log-odds*, the result is always a probability, and each weight has a plain meaning, which is why it is still the baseline for credit, medicine and risk work (in the United States, for example, a lender must give specific reasons for refusing credit, and a weight is a reason that can be stated).

**A real case: the 23 flights before Challenger (Dalal, Fowlkes and Hoadley, 1989).** The space shuttle Challenger was launched on 28 January 1986 on a morning colder than any earlier launch, and was lost 73 seconds later; the Rogers Commission traced the accident to the failure of an O-ring joint seal in a solid rocket booster in the cold. Dalal, Fowlkes and Hoadley (*Journal of the American Statistical Association* 84:945 to 957, 1989), "Risk Analysis of the Space Shuttle: Pre-Challenger Prediction of Failure", fitted a logistic regression to the 23 earlier flights to ask what those flights had said about temperature. The data are in the UCI repository: for each flight, the launch temperature and how many of the 6 field-joint O-rings showed thermal distress (erosion or blow-by).

**What the 23 flights say (measured for this lesson).** Seven flights had at least one ring in distress. All 4 flights below 65 °F did (53, 57, 58 and 63 °F); of the 19 flights at 65 °F or more, 3 did. A logistic regression gives log-odds = $15.0429 - 0.23216 \times$ temperature, which is an **odds ratio of 10.19 for every 10 °F colder** (Wald 95% interval 1.22 to 85.03: wide, because there are only 23 flights). The model's probability at 70 °F is 0.230 and at 53 °F, the coldest flight, 0.939. A straight line fitted to the same zeros and ones says 1.75 at 31 °F and -0.12 at 81 °F. And the logistic curve says 0.9996 at 31 °F, which is a statement about a temperature 22 °F below the coldest flight in the data: the curve is confident there because that is what a sigmoid does far from the middle, not because the data checked it.

What you will be able to do after this module:

- Compute odds, log-odds, probabilities and log-loss by hand, and fit a logistic regression by Newton's method.
- Read an odds ratio with its interval, and say what it does and does not say about the probability.
- Recognise perfect separation and fix it with a penalty; recognise a solver that stopped early.
- Know what scikit-learn 1.10's `LogisticRegression` does by default (it is penalised: `alpha=1`).

---

## 1. Build It Up: From Counts to a Fitted Curve

### 1.1 By Hand: Odds, Log-Odds and the Score of Knowing Nothing

Count first. Of the 23 flights, 7 had a ring in distress and 16 did not. The probability is $7/23 = 0.3043$. The **odds** are the ratio of the two counts, $p/(1-p) = 7/16 = 0.4375$, and the **log-odds** (the *logit*) are $\ln 0.4375 = -0.827$. A model that ignores the temperature can only say "0.304" every time. Its score under **log-loss**, the average of $-\ln$ of the probability given to what happened, is

$$-\frac{1}{23}\Big(7\ln\tfrac{7}{23} + 16\ln\tfrac{16}{23}\Big) = 0.6145.$$

**Pause here.** Before you read on: what log-loss does a model get that says 0.5 for every flight? And what is the odds ratio of the 2 × 2 table (cold = below 65 °F, warm = 65 °F and above, distress or not), given that one cell is zero?

<details><summary>Answer</summary>

Saying 0.5 for everyone costs $-\ln 0.5 = 0.6931$ on every flight, so the log-loss is **0.6931**; always saying 0.304 is better (0.6145) because it knows the base rate. The table is cold: 4 with and 0 without distress; warm: 3 with and 16 without. The odds ratio is $(4 \times 16)/(0 \times 3)$, which is infinite; adding 0.5 to each cell (a standard small-count fix) gives $(4.5 \times 16.5)/(0.5 \times 3.5) = $ **42.4**. A zero cell means the table has no finite answer; the model below will give a finite one by using the temperature as a number.

</details>

### 1.2 The Slow Way: Newton's Method From Zero, by Program

Put the probability through a sigmoid, $p = \sigma(b + wx) = 1/(1 + e^{-(b + wx)})$, with $x = (\text{temperature} - 70)/10$, so $b$ is the log-odds at 70 °F and $w$ is the change in log-odds per 10 °F. The mean log-loss is a function of $(b, w)$. There is no formula for the minimum, so it is found by walking: **Newton's method** uses the slope (the gradient) and the curvature (the Hessian) of the loss at each point to jump to where a quadratic with those values would bottom out. The program below does it in the standard library, and runs plain gradient descent for comparison.

```python
"""Twenty-three shuttle flights, one logistic regression, by hand and by program.

The data are the 23 flights before the Challenger accident (UCI repository, Draper 1993; the analysis follows Dalal, Fowlkes and Hoadley 1989): the launch temperature in
degrees Fahrenheit and how many of the 6 O-rings showed thermal distress (erosion or blow-by). The outcome here is "any ring in distress". The temperature is rescaled to
x = (temperature - 70) / 10 so the numbers stay small. Standard library only, so it runs in the page.
"""
import math

FLIGHTS = [(66, 0), (70, 1), (69, 0), (68, 0), (67, 0), (72, 0), (73, 0), (70, 0), (57, 1), (63, 1), (70, 1), (78, 0), (67, 0), (53, 2), (67, 0), (75, 0), (70, 0),
           (81, 0), (76, 0), (79, 0), (75, 2), (76, 0), (58, 1)]
temps = [t for t, _ in FLIGHTS]
y = [1 if rings else 0 for _, rings in FLIGHTS]
x = [(t - 70) / 10 for t in temps]
n = len(y)

# 1. By hand: odds from counts, and the score of a model that ignores the temperature.
p = sum(y) / n
print(f"{sum(y)} of {n} flights had a ring in distress: probability {p:.4f}, odds {sum(y)}/{n - sum(y)} = {p / (1 - p):.4f}, log-odds {math.log(p / (1 - p)):.4f}")
cold = [yy for t, yy in zip(temps, y) if t < 65]
warm = [yy for t, yy in zip(temps, y) if t >= 65]
print(f"below 65 F: {sum(cold)} of {len(cold)} in distress; at 65 F or more: {sum(warm)} of {len(warm)}")
a, b, c, d = sum(cold) + 0.5, len(cold) - sum(cold) + 0.5, sum(warm) + 0.5, len(warm) - sum(warm) + 0.5
print(f"odds ratio of the 2 x 2 table with 0.5 added to each cell (the raw table has a zero): {a * d / (b * c):.1f}")
loss0 = -sum(math.log(p if yy else 1 - p) for yy in y) / n
print(f"log-loss of the model that always says {p:.3f}: {loss0:.4f}")


def sigmoid(z):
    return 1 / (1 + math.exp(-z))


def loss_grad_hess(b0, w):
    """Mean log-loss, its gradient, and its 2 x 2 Hessian for p = sigmoid(b0 + w x)."""
    total, g0, g1, h00, h01, h11 = 0.0, 0.0, 0.0, 0.0, 0.0, 0.0
    for xi, yi in zip(x, y):
        pi = sigmoid(b0 + w * xi)
        total -= math.log(pi if yi else 1 - pi)
        g0, g1 = g0 + (pi - yi), g1 + (pi - yi) * xi
        s = pi * (1 - pi)
        h00, h01, h11 = h00 + s, h01 + s * xi, h11 + s * xi * xi
    return total / n, (g0 / n, g1 / n), (h00 / n, h01 / n, h11 / n)


# 2. The slow way, with a formula: Newton's method. Each step solves H step = gradient.
print("\nNewton's method from b = w = 0 (b is the log-odds at 70 F, w the change per 10 F):")
print("step       b         w     mean log-loss   gradient size")
b0, w = 0.0, 0.0
history = []
for step in range(0, 9):
    loss, (g0, g1), (h00, h01, h11) = loss_grad_hess(b0, w)
    history.append(loss)
    print(f"{step:4d} {b0:9.4f} {w:9.4f} {loss:14.6f} {math.hypot(g0, g1):15.2e}")
    det = h00 * h11 - h01 * h01
    b0, w = b0 - (h11 * g0 - h01 * g1) / det, w - (-h01 * g0 + h00 * g1) / det
best = history[-1]
slope = w / 10
print(f"\nin the units of the table: log-odds = {b0 - w * 7:.4f} - {-slope:.5f} * temperature  (per degree)")
print(f"odds ratio for 10 F colder: {math.exp(-w):.2f}; probability of distress at 70 F {sigmoid(b0):.3f}, at 53 F {sigmoid(b0 + w * -1.7):.3f}")

# 3. The slow way, with no formula: plain gradient descent with the safe step 1 / lambda_max from the same start.
h00, h01, h11 = loss_grad_hess(b0, w)[2]
lam = 0.5 * (h00 + h11 + math.sqrt((h00 - h11) ** 2 + 4 * h01 * h01))
eta = 1 / lam
print(f"\nsteps to get within a tolerance of the best log-loss {best:.6f}:")
print("tolerance   Newton   gradient descent (step 1/lambda_max = %.3f)" % eta)
for tol in (1e-3, 1e-6, 1e-10):
    newton = next(k for k, v in enumerate(history) if v - best < tol)
    bg, wg, count = 0.0, 0.0, 0
    while count < 200000 and loss_grad_hess(bg, wg)[0] - best >= tol:
        _, (g0, g1), _ = loss_grad_hess(bg, wg)
        bg, wg, count = bg - eta * g0, wg - eta * g1, count + 1
    print(f"{tol:9.0e} {newton:8d}   {count:d}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
7 of 23 flights had a ring in distress: probability 0.3043, odds 7/16 = 0.4375, log-odds -0.8267
below 65 F: 4 of 4 in distress; at 65 F or more: 3 of 19
odds ratio of the 2 x 2 table with 0.5 added to each cell (the raw table has a zero): 42.4
log-loss of the model that always says 0.304: 0.6145

Newton's method from b = w = 0 (b is the log-odds at 70 F, w the change per 10 F):
step       b         w     mean log-loss   gradient size
   0    0.0000    0.0000       0.693147        2.59e-01
   1   -0.8476   -1.4952       0.460544        4.95e-02
   2   -1.1316   -2.1125       0.442579        8.99e-03
   3   -1.2037   -2.3060       0.441639        5.84e-04
   4   -1.2085   -2.3215       0.441635        3.30e-06
   5   -1.2085   -2.3216       0.441635        1.11e-10
   6   -1.2085   -2.3216       0.441635        3.02e-17
   7   -1.2085   -2.3216       0.441635        4.10e-17
   8   -1.2085   -2.3216       0.441635        1.24e-17

in the units of the table: log-odds = 15.0429 - 0.23216 * temperature  (per degree)
odds ratio for 10 F colder: 10.19; probability of distress at 70 F 0.230, at 53 F 0.939

steps to get within a tolerance of the best log-loss 0.441635:
tolerance   Newton   gradient descent (step 1/lambda_max = 6.686)
    1e-03        2   6
    1e-06        4   18
    1e-10        5   35
```

What to notice:

- **The counts match section 1.1** (probability 0.3043, odds 0.4375, log-loss 0.6145 for the constant model, 42.4 for the zero-corrected table).
- **Newton reaches the minimum in 4 to 5 steps**: the loss goes 0.6931, 0.4605, 0.4426, 0.4416, 0.441635, and the gradient falls $0.26, 0.05, 0.009, 6 \times 10^{-4}, 3 \times 10^{-6}$: the number of correct digits roughly doubles each step.
- **The result** is $b = -1.2085$ and $w = -2.3216$, which in degrees is $15.0429 - 0.23216 \times$ temperature, and the odds ratio for 10 °F colder is $e^{2.3216} = 10.19$.
- **Gradient descent** with the safe step $1/\lambda_{\max} = 6.69$ needs 6, 18 and 35 steps to come within $10^{-3}$, $10^{-6}$ and $10^{-10}$ of the best loss, against Newton's 2, 4 and 5. On two weights the difference is small; on thousands of columns Newton's matrix solve is what costs, which is why large models use first-order methods.

### 1.3 One Change at a Time

**Step 1: a straight line on 0 and 1.** Least squares on the zeros and ones gives $0.2881$ at 70 °F, which is fine, but 1.746 at 31 °F and -0.123 at 81 °F: it is not a probability, and nothing stops it leaving $[0, 1]$.

**Step 2: put the line inside a sigmoid.** Let the *log-odds* be the straight line. Odds run from 0 to infinity, their log from minus to plus infinity, so any value of $b + wx$ is allowed and $\sigma$ turns it back into a probability in $(0, 1)$. At 31 °F the model says 0.9996 and at 81 °F 0.0227, and it cannot go outside.

**Step 3: score it with log-loss and not squared error.** The log-loss is the negative log of the probability the model gave to what happened (the Bernoulli likelihood, Module 02.07), it is convex in $(b, w)$, and it punishes a confident mistake heavily. Squared error on a sigmoid is not convex, and its gradient *vanishes* for the worst mistakes: at log-odds $-6$ for an outcome that happened, the log-loss gradient is $-0.9975$ and the squared-error gradient $-0.00246$, 405 times smaller, so a model that is confidently wrong learns almost nothing from it.

**Step 4: fit it.** Workflow 1 fits the 23 flights with statsmodels and scikit-learn and gets the same weights as the program: intercept 15.0429 and slope -0.23216 per degree. The mean log-loss is 0.4416 against 0.6145 for the constant; the likelihood-ratio statistic is 7.95 (one degree of freedom, $p = 0.0048$); at a threshold of 0.5, 20 of 23 flights are called right, against 16 of 23 for always saying "no distress".

**Step 5: read the weight as an odds ratio.** Each 10 °F colder multiplies the odds by 10.19 (95% interval 1.22 to 85.03). The interval is the honest part: with 7 events, the data are compatible with anything from a modest to an enormous effect. And an odds ratio is not a risk ratio: at 70 °F the model's probability is 0.230 and 10 °F colder it is 0.7527, a probability ratio of 3.27, not 10.19 (the table of section 2, produced by the second program below).

![Probability of an O-ring in distress against launch temperature: the 23 flights as dots at 0 and 1, a logistic curve with a 95% band, and a straight line that goes below 0 above 77 degrees and above 1 below 32 degrees. The region colder than 53 degrees is shaded.](images/logit-challenger-fit.svg)

*The 23 flights, a logistic curve and a straight line. The shaded band is colder than any flight in the data, and the logistic curve there, near 1, is extrapolation.*

**Step 6: more than one feature.** Workflow 2 uses 32 economics students (Spector and Mazzeo; GRADE is 1 if a student improved, with the grade point average before the course, an entry test, and a new teaching method). The method's weight is 2.379, an odds ratio of **10.79** (1.34 to 86.9) *with GPA and test score held fixed*. For a student at the average GPA the probability moves from 0.107 to 0.563; for a student with a GPA of 3.8 from 0.452 to 0.899. The odds ratio is 10.79 for both, the risk ratio is 5.28 and 1.99.

**Step 7: classes that a line separates.** Setosa and versicolor irises are separated by petal length (setosa 1.0 to 1.9 cm, versicolor 3.0 to 5.1 cm). Any line through the gap classifies all 100 flowers right, and the log-loss *keeps falling as the slope grows*: 0.243 at slope 1, 0.0064 at 5, $5 \times 10^{-7}$ at 20, $3 \times 10^{-14}$ at 50. There is no best weight. The slope that an unpenalised fit reports is wherever the optimizer stopped: 11.8, 33.7, 37.6, 39.9 and 42.2 for 10, 30, 100, 300 and 1,000 iterations. A penalty on the squared weight turns the curve back up (figure) and gives a finite answer.

![Mean log-loss against the slope when petal length separates setosa from versicolor, on a log axis. With no penalty the curve falls for ever; with a penalty of 0.01 or 1 on the squared weight it has a minimum, at a slope near 7 and near 3.](images/logit-separation.svg)

*When a line separates the classes, the unpenalised loss has no minimum. A penalty makes one.*

**Step 8: the solver and the scale.** Workflow 4 fits the 23 flights with three solvers. As measured (53 to 81 °F), `lbfgs` needs 20 iterations; given a limit of 10, it stops and returns a slope of -0.09257, wrong by 60%, with a `ConvergenceWarning`. With the temperature standardised, it converges in 8. `newton-cholesky` needs 5 iterations either way, and `newton-cg` 15 and 5.

### 1.4 Try It: Fit the Shuttle Data Yourself

The lab shows the 23 flights, the curve of the two weights you set, and the best-fitting curve dashed. Two sliders set the weights directly: the log-odds at 70 °F and the change per 10 °F. Two buttons take a Newton step or a gradient step (with the safe step size) from wherever you are. A third slider picks a temperature to predict for. Things to try:

- **Press "Newton step" five times from the start.** The log-loss goes 0.693, 0.461, 0.443, 0.442 and then stays: the line is the best fit, and the status line says the gradient is zero there. The odds ratio for 10 °F colder reads 10.19.
- **Press "Reset", then "Gradient step" 18 times.** It gets within $10^{-6}$ of the best loss, where Newton needed 4 steps.
- **Set the slope to 0 and the intercept to -0.83.** This is the model that ignores temperature: log-loss 0.6145, and 16 of 23 flights called right. Now set the slope to -2.3 and the intercept to -1.2, and the log-loss is within 0.001 of the best.
- **Slide the prediction temperature down to 31.** The probability reads 0.9996, and the status line says that this is colder than any flight in the data. Now set the slope to -1 (a flatter curve) and the intercept to -0.95: the log-loss is 0.487, only 0.045 above the best, and the probability at 31 °F is 0.95 rather than 0.9996. The data cannot tell these curves apart at 31 °F, because they have nothing there.
- **Look at the odds ratio and the probabilities together.** At the best fit, 10 °F colder always multiplies the odds by 10.19, but the probability goes from 0.03 at 80 °F to 0.23 at 70 °F (a rise of 0.20) and from 0.23 to 0.75 at 60 °F (a rise of 0.52).

<!-- play: logit-odds-lab -->

---

## 2. The Mathematics: Log-Odds, Log-Loss, Newton and Separation

### The Model and the Sigmoid

For features $x$ the model is

$$\ln\frac{P(y = 1\mid x)}{P(y = 0\mid x)} = w^Tx + b, \qquad P(y = 1\mid x) = \sigma(w^Tx + b), \qquad \sigma(z) = \frac{1}{1 + e^{-z}}.$$

The sigmoid has the derivative identity $\sigma'(z) = \sigma(z)\big(1 - \sigma(z)\big)$, at most $1/4$, reached at $z = 0$. This is why the curve in the picture is steep only in the middle and why a confident prediction ($|z|$ large) is hard to move.

### Log-Loss Is the Bernoulli Likelihood

With $p_i = \sigma(w^Tx_i + b)$ and $y_i \in \{0, 1\}$, the likelihood of the data is $\prod_i p_i^{y_i}(1 - p_i)^{1 - y_i}$, and the mean negative log of it is the **log-loss**:

$$J(w, b) = -\frac{1}{n}\sum_{i=1}^{n}\Big[y_i\ln p_i + (1 - y_i)\ln(1 - p_i)\Big].$$

Minimising it is maximum likelihood (Module 02.07), and it is the cross-entropy between the data and the model (Module 02.08). Using $\sigma' = \sigma(1 - \sigma)$ the gradient simplifies to the residual form of least squares:

$$\nabla_w J = \frac{1}{n}X^T(p - y), \qquad \nabla^2_w J = \frac{1}{n}X^TSX, \qquad S = \operatorname{diag}\big(p_i(1 - p_i)\big).$$

$S$ has non-negative entries, so the Hessian is positive semi-definite and $J$ is convex: every local minimum is global. It is not *strictly* convex everywhere, and this is where separation (below) comes from.

### Newton's Method Is Reweighted Least Squares

Newton's step $w \leftarrow w - (X^TSX)^{-1}X^T(p - y)$ can be rewritten as $w \leftarrow (X^TSX)^{-1}X^TS\,z$ with the "working response" $z = Xw + S^{-1}(y - p)$: a weighted least-squares fit with weights $p_i(1 - p_i)$, repeated until the weights stop changing. That is **iteratively reweighted least squares** (IRLS), the algorithm inside most statistics packages (Workflow 4's `newton-cholesky` is the same idea). The step needs the $d \times d$ matrix $X^TSX$, which costs $O(nd^2)$ to form and $O(d^3)$ to solve: fine for 2 weights or a few hundred, not for thousands, where first-order solvers (`lbfgs`, `sag`) are used. Section 1.2 measured the quadratic convergence on two weights.

### Standard Errors and Odds-Ratio Intervals

At the maximum the inverse of the Fisher information, $(X^TSX)^{-1}$ (without the $1/n$), is the approximate covariance of $\hat{w}$; its diagonal gives the standard errors, and a **Wald interval** for a weight is $\hat{w} \pm 1.96\,\mathrm{SE}$. Exponentiating the ends gives the interval for the odds ratio. For the shuttle data the slope per 10 °F is $-2.3216$ with standard error 1.0824, so the odds ratio for 10 °F colder is $e^{2.3216} = 10.19$ with interval $e^{2.3216 \pm 1.96 \times 1.0824} = (1.22, 85.03)$. With 7 events the normal approximation is crude, which is one reason to treat the interval as a warning about how little the data say, not as a measurement of it.

### Reading a Weight: Odds Ratios, Not Risk Ratios

A one-unit increase in feature $j$, with the others held fixed, multiplies the odds by $e^{w_j}$. Probability is another matter: if the starting probability is $p_0$ the new probability is $\dfrac{e^{w}p_0/(1-p_0)}{1 + e^{w}p_0/(1-p_0)}$, and the ratio of probabilities (the *relative risk*) is close to $e^{w}$ only when $p_0$ is small. The second program prints the table; the picture shows the shape.

```python
"""An odds ratio is not a risk ratio: what "the odds double" does to a probability, at different starting points.

Odds = p / (1 - p). A logistic-regression weight w multiplies the odds by exp(w) for each unit of its feature. The probability after the change is
odds / (1 + odds). Standard library only, so it runs in the page.
"""
import math


def after(p0, odds_ratio):
    odds = p0 / (1 - p0) * odds_ratio
    return odds / (1 + odds)


print("starting probability   odds ratio   new probability   relative risk (new / old)   change in probability")
for odds_ratio in (2.0, 10.19):
    for p0 in (0.001, 0.01, 0.05, 0.23, 0.50, 0.80, 0.95):
        p1 = after(p0, odds_ratio)
        print(f"{p0:20.3f} {odds_ratio:12.2f} {p1:17.4f} {p1 / p0:27.2f} {p1 - p0:+23.4f}")
    print()

print("the same odds ratio of 10.19 as a step on the log-odds scale: ln(10.19) =", round(math.log(10.19), 4))
print("two steps of 10 F colder multiply the odds by", round(10.19**2, 1), "(not twice the probability)")
```

**Observed output:**

```text
starting probability   odds ratio   new probability   relative risk (new / old)   change in probability
               0.001         2.00            0.0020                        2.00                 +0.0010
               0.010         2.00            0.0198                        1.98                 +0.0098
               0.050         2.00            0.0952                        1.90                 +0.0452
               0.230         2.00            0.3740                        1.63                 +0.1440
               0.500         2.00            0.6667                        1.33                 +0.1667
               0.800         2.00            0.8889                        1.11                 +0.0889
               0.950         2.00            0.9744                        1.03                 +0.0244

               0.001        10.19            0.0101                       10.10                 +0.0091
               0.010        10.19            0.0933                        9.33                 +0.0833
               0.050        10.19            0.3491                        6.98                 +0.2991
               0.230        10.19            0.7527                        3.27                 +0.5227
               0.500        10.19            0.9106                        1.82                 +0.4106
               0.800        10.19            0.9761                        1.22                 +0.1761
               0.950        10.19            0.9949                        1.05                 +0.0449

the same odds ratio of 10.19 as a step on the log-odds scale: ln(10.19) = 2.3214
two steps of 10 F colder multiply the odds by 103.8 (not twice the probability)
```

![Left: the probability after the odds are multiplied by 2 or by 10.19, against the probability before; both curves lie above the diagonal. Right: the risk ratio against the starting probability on a log axis: near 2 and 10 at small probabilities, falling to 1 as the starting probability approaches 1.](images/logit-odds-vs-risk.svg)

*An odds ratio is a risk ratio only for rare events.*

What to notice: doubling the odds from 0.001 gives 0.0020 (risk ratio 2.00), from 0.50 gives 0.6667 (risk ratio 1.33) and from 0.95 gives 0.9744 (1.03). The model's 10.19 for 10 °F colder is a risk ratio of 10.10 starting at 0.001, 6.98 from 0.05, 3.27 from 0.23 (the 70 °F to 60 °F move of the shuttle model) and 1.22 from 0.80. Stating "the odds ratio is 2.5, so the applicant is 2.5 times as likely to default" is wrong unless the default rate is small.

![The mean log-loss of the shuttle model over its two weights, with the path of Newton's method reaching the minimum in five steps and the path of gradient descent creeping towards it in eighteen.](images/logit-newton-vs-gradient.svg)

*Newton's method uses the curvature to go straight to the bottom; gradient descent follows the valley floor.*

### Perfect Separation

Suppose some direction $w_0$ classifies every point right: with labels $y_i \in \{-1, +1\}$, $y_i\,x_i^Tw_0 > 0$ for all $i$. Then along the ray $t\,w_0$ every term of the log-loss is $\ln(1 + e^{-t\,y_ix_i^Tw_0}) \to 0$ as $t \to \infty$: the infimum of the loss is 0 and **no finite weight reaches it**. The optimizer reports wherever it stopped (Workflow 3), and the standard errors in a statistics package are meaningless. Adding an $\ell_2$ penalty $\tfrac{\alpha}{2n}\|w\|^2$ makes the objective strictly convex and coercive, so a unique finite minimum exists (Senior Drill 2). Separation can also be a sign that a feature leaks the label.

### What scikit-learn 1.10 Minimises

`LogisticRegression` in scikit-learn 1.10 **penalises by default**. Its objective is

$$\frac{1}{n}\sum_i \text{log-loss}_i + \frac{\alpha}{2n}\|w\|_2^2 \qquad (\texttt{alpha=1.0},\ \text{the intercept is not penalised}),$$

where `alpha` is $1/C$ in the older `C` parameter, which is deprecated in 1.10; `alpha=0` is the unpenalised fit (it needs full-rank features), and the `penalty=` argument is gone (L1 and elastic net come through `l1_ratio`). For the shuttle data the penalised default gives slope -0.2295 where the unpenalised fit gives -0.23216 (Workflow 1). Always say which you used, and standardise the columns before penalising (Module 03).

---

## 3. Real Case Study: What 23 Flights Can and Cannot Say

Put the pieces of the shuttle case together, using only what the data and the model support.

- **The temperature matters in these data.** The likelihood-ratio statistic of 7.95 ($p = 0.0048$) against the constant model, a log-loss of 0.4416 against 0.6145, and the 4 of 4 distress below 65 °F, all say so. A model without temperature has no basis to say anything else.
- **The size of the effect is uncertain.** An odds ratio of 10.19 per 10 °F with an interval of 1.22 to 85.03 is "probably large, size unknown". The interval comes from 7 events.
- **The prediction at 31 °F is extrapolation.** The coldest flight in the data was 53 °F. The logistic curve is nearly flat at 1 there (0.9996), and the band in the figure is wide at the cold end. The Wald 95% interval for the probability at 31 °F runs from 0.48 to nearly 1 (at 53 °F, 0.35 to 0.998; at 70 °F, 0.085 to 0.49), and even that assumes that the sigmoid shape holds outside the data. This is the Module 02 lesson in a classification model: a flexible curve fitted on one range is not a statement about another.
- **A threshold of 0.5 and "accuracy" are not the point.** The model calls 20 of 23 flights right, against 16 of 23 for "never", but what matters is the probability at the temperatures of interest and what is at stake.
- **Counting rings, not flights, is a different model.** This lesson models "any ring in distress" (7 of 23 flights). Dalal et al. treat the number of distressed rings out of 6 per flight as a binomial count, a richer model with more information per flight; the data file above has the counts.

What to do about it, in any logistic-regression project:

1. **Report intervals, not only the point estimate**, and say how many events there are.
2. **Check the range of the inputs at serving time** (Module 02): a sigmoid is confident far from the data for the wrong reason.
3. **Say "odds ratio", not "times as likely"**, unless the base rate is small.
4. **Check for separation** (huge weights, `ConvergenceWarning`, standard errors in the thousands) and for a feature that leaks the label.
5. **Standardise and set a penalty on purpose.** Know whether the library penalised you by default.

---

## 4. Practical Hands-On Workflows (Python 3.13, NumPy 2.5, scikit-learn 1.10, statsmodels 0.15)

### Workflow 1: The Shuttle Flights, Logit Against a Straight Line

The data file is `o-ring-erosion-or-blowby.data` from the [UCI repository](https://archive.ics.uci.edu/dataset/92/challenger+usa+space+shuttle+o+ring).

```python
import warnings

import numpy as np
import statsmodels.api as sm
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss

warnings.filterwarnings("ignore")
# UCI "Challenger USA Space Shuttle O-Ring" (o-ring-erosion-or-blowby.data): columns are rings at risk, rings in distress, launch temperature (F), test pressure, flight order
rows = np.array([[float(v) for v in line.split()] for line in open("o-ring-erosion-or-blowby.data")])
temp, distress = rows[:, 2], rows[:, 1]
y = (distress > 0).astype(float)                       # any ring in distress
print(f"{len(y)} flights, {int(y.sum())} with at least one ring in distress; temperatures {temp.min():.0f} to {temp.max():.0f} F")

X = sm.add_constant(temp)
logit = sm.Logit(y, X).fit(disp=0)
b, w = logit.params
lo, hi = logit.conf_int()[1]
print("\nlogistic regression (statsmodels, maximum likelihood)")
print(f"  log-odds = {b:.4f} - {-w:.5f} * temperature; standard errors {logit.bse[0]:.3f} and {logit.bse[1]:.4f}")
print(f"  odds ratio per 10 F colder: {np.exp(-10 * w):.2f}, 95% interval {np.exp(-10 * hi):.2f} to {np.exp(-10 * lo):.2f}  (Wald)")
print(f"  mean log-loss {-logit.llf / len(y):.4f} against {-logit.llnull / len(y):.4f} for the constant; likelihood-ratio statistic {2 * (logit.llf - logit.llnull):.2f}, p = {logit.llr_pvalue:.4f}")

print("\nthe same fit in scikit-learn (alpha=0 means no penalty; the default alpha=1 is a penalty)")
sk = LogisticRegression(alpha=0, max_iter=10000).fit(temp.reshape(-1, 1), y)
print(f"  alpha=0: intercept {sk.intercept_[0]:.4f}, slope {sk.coef_[0][0]:.5f}, log-loss {log_loss(y, sk.predict_proba(temp.reshape(-1, 1))[:, 1]):.4f}")
default = LogisticRegression(max_iter=10000).fit(temp.reshape(-1, 1), y)
print(f"  default alpha=1:  intercept {default.intercept_[0]:.4f}, slope {default.coef_[0][0]:.5f}, log-loss {log_loss(y, default.predict_proba(temp.reshape(-1, 1))[:, 1]):.4f}   (a different model: it is penalised)")

print("\npredicted probability of at least one ring in distress, logistic against a straight line fitted to the 0/1 outcome")
line = sm.OLS(y, X).fit()
print(f"{'temperature':>12s} {'logistic':>9s} {'straight line':>14s}")
for t in (31, 53, 60, 65, 70, 75, 81):
    flag = "   (outside the data: 53 to 81 F)" if t < 53 or t > 81 else ""
    print(f"{t:10d} F {logit.predict([[1, t]])[0]:9.4f} {line.predict([[1, t]])[0]:14.4f}{flag}")

print("\nflights called correctly at a threshold of 0.5:", int(((logit.predict(X) > 0.5) == (y == 1)).sum()), "of", len(y), "; always saying 'no distress' gets", int((y == 0).sum()), "of", len(y))
print("flights above 65 F in distress:", int(y[temp > 65].sum()), "of", int((temp > 65).sum()), "; at or below 65 F:", int(y[temp <= 65].sum()), "of", int((temp <= 65).sum()))

print("\nWald 95% interval for the probability (on the log-odds scale, then through the sigmoid)")
for t in (31, 53, 70):
    x = np.array([1.0, t])
    eta, se = x @ logit.params, float(np.sqrt(x @ logit.cov_params() @ x))
    print(f"  {t} F: {1 / (1 + np.exp(-eta)):.4f}, interval {1 / (1 + np.exp(-(eta - 1.959964 * se))):.3f} to {1 / (1 + np.exp(-(eta + 1.959964 * se))):.6f}")
```

**Observed output:**

```text
23 flights, 7 with at least one ring in distress; temperatures 53 to 81 F

logistic regression (statsmodels, maximum likelihood)
  log-odds = 15.0429 - 0.23216 * temperature; standard errors 7.379 and 0.1082
  odds ratio per 10 F colder: 10.19, 95% interval 1.22 to 85.03  (Wald)
  mean log-loss 0.4416 against 0.6145 for the constant; likelihood-ratio statistic 7.95, p = 0.0048

the same fit in scikit-learn (alpha=0 means no penalty; the default alpha=1 is a penalty)
  alpha=0: intercept 15.0429, slope -0.23216, log-loss 0.4416
  default alpha=1:  intercept 14.8618, slope -0.22950, log-loss 0.4416   (a different model: it is penalised)

predicted probability of at least one ring in distress, logistic against a straight line fitted to the 0/1 outcome
 temperature  logistic  straight line
        31 F    0.9996         1.7460   (outside the data: 53 to 81 F)
        53 F    0.9392         0.9236
        60 F    0.7527         0.6619
        65 F    0.4881         0.4750
        70 F    0.2300         0.2881
        75 F    0.0855         0.1012
        81 F    0.0227        -0.1231

flights called correctly at a threshold of 0.5: 20 of 23 ; always saying 'no distress' gets 16 of 23
flights above 65 F in distress: 3 of 19 ; at or below 65 F: 4 of 4

Wald 95% interval for the probability (on the log-odds scale, then through the sigmoid)
  31 F: 0.9996, interval 0.482 to 1.000000
  53 F: 0.9392, interval 0.350 to 0.997753
  70 F: 0.2300, interval 0.085 to 0.489548
```

What to notice: statsmodels and scikit-learn (with `alpha=0`) give the same weights as the from-scratch program; the straight line leaves $[0, 1]$ at both ends; the default `alpha=1` fit has a slightly different slope (-0.22950) because it is penalised.

### Workflow 2: Several Features, Odds Ratios Holding the Others Fixed

```python
import warnings

import numpy as np
import statsmodels.api as sm
from sklearn.linear_model import LogisticRegression

warnings.filterwarnings("ignore")
# Spector and Mazzeo (1980): 32 economics students. GRADE = 1 if the grade in a later course was higher than in an earlier one; GPA = grade point average before the course;
# TUCE = score on an entry exam; PSI = 1 if the student was taught by the new method.
data = sm.datasets.spector.load_pandas().data
print(data.describe().loc[["count", "mean", "min", "max"]].round(2).to_string())
y = data["GRADE"].to_numpy()
X = sm.add_constant(data[["GPA", "TUCE", "PSI"]])

fit = sm.Logit(y, X).fit(disp=0)
ci = fit.conf_int()
print("\nlogistic regression, maximum likelihood (statsmodels)")
print(f"{'':>10s} {'weight':>8s} {'std err':>8s} {'odds ratio':>11s}  {'95% interval for the odds ratio':>32s}")
for name in X.columns:
    print(f"{name:>10s} {fit.params[name]:8.3f} {fit.bse[name]:8.3f} {np.exp(fit.params[name]):11.3f}  [{np.exp(ci.loc[name, 0]):8.3f}, {np.exp(ci.loc[name, 1]):8.3f}]")
print(f"log-likelihood {fit.llf:.3f} (constant only {fit.llnull:.3f}); likelihood-ratio statistic {2 * (fit.llf - fit.llnull):.2f} on 3 degrees of freedom, p = {fit.llr_pvalue:.4f}")

mean = data[["GPA", "TUCE"]].mean()
print("\nthe same student, taught by the old and the new method (GPA and TUCE at their means)")
p = [fit.predict(np.array([[1, mean["GPA"], mean["TUCE"], psi]]))[0] for psi in (0, 1)]
print(f"  probability of improving: {p[0]:.3f} -> {p[1]:.3f}; odds {p[0] / (1 - p[0]):.3f} -> {p[1] / (1 - p[1]):.3f}; odds ratio {p[1] / (1 - p[1]) / (p[0] / (1 - p[0])):.3f}, risk ratio {p[1] / p[0]:.2f}")
print("the same change for a student with a GPA of 3.8 (a higher starting probability):")
q = [fit.predict(np.array([[1, 3.8, mean["TUCE"], psi]]))[0] for psi in (0, 1)]
print(f"  probability of improving: {q[0]:.3f} -> {q[1]:.3f}; odds ratio {q[1] / (1 - q[1]) / (q[0] / (1 - q[0])):.3f} (the same), risk ratio {q[1] / q[0]:.2f}")

print("\nstandardising the two numeric columns changes the units of the weights, not the fit")
Z = data[["GPA", "TUCE", "PSI"]].copy()
Z[["GPA", "TUCE"]] = (Z[["GPA", "TUCE"]] - Z[["GPA", "TUCE"]].mean()) / Z[["GPA", "TUCE"]].std()
fz = sm.Logit(y, sm.add_constant(Z)).fit(disp=0)
print(f"  log-likelihood {fz.llf:.3f} (the same); odds ratio per standard deviation of GPA {np.exp(fz.params['GPA']):.2f}, of TUCE {np.exp(fz.params['TUCE']):.2f}, for PSI {np.exp(fz.params['PSI']):.2f}")

print("\nscikit-learn on the same table (alpha=0, no penalty) and with its default penalty (alpha=1)")
cols = ["GPA", "TUCE", "PSI"]
for alpha in (0, 1):
    m = LogisticRegression(alpha=alpha, max_iter=10000).fit(data[cols], y)
    print(f"  alpha={alpha}: intercept {m.intercept_[0]:7.3f}, weights " + ", ".join(f"{c} {v:.3f}" for c, v in zip(cols, m.coef_[0])))
```

**Observed output:**

```text
         GPA   TUCE    PSI  GRADE
count  32.00  32.00  32.00  32.00
mean    3.12  21.94   0.44   0.34
min     2.06  12.00   0.00   0.00
max     4.00  29.00   1.00   1.00

logistic regression, maximum likelihood (statsmodels)
             weight  std err  odds ratio   95% interval for the odds ratio
     const  -13.021    4.931       0.000  [   0.000,    0.035]
       GPA    2.826    1.263      16.880  [   1.420,  200.624]
      TUCE    0.095    0.142       1.100  [   0.833,    1.452]
       PSI    2.379    1.065      10.791  [   1.339,   86.938]
log-likelihood -12.890 (constant only -20.592); likelihood-ratio statistic 15.40 on 3 degrees of freedom, p = 0.0015

the same student, taught by the old and the new method (GPA and TUCE at their means)
  probability of improving: 0.107 -> 0.563; odds 0.120 -> 1.290; odds ratio 10.791, risk ratio 5.28
the same change for a student with a GPA of 3.8 (a higher starting probability):
  probability of improving: 0.452 -> 0.899; odds ratio 10.791 (the same), risk ratio 1.99

standardising the two numeric columns changes the units of the weights, not the fit
  log-likelihood -12.890 (the same); odds ratio per standard deviation of GPA 3.74, of TUCE 1.45, for PSI 10.79

scikit-learn on the same table (alpha=0, no penalty) and with its default penalty (alpha=1)
  alpha=0: intercept -13.021, weights GPA 2.826, TUCE 0.095, PSI 2.379
  alpha=1: intercept  -7.949, weights GPA 1.210, TUCE 0.130, PSI 1.162
```

What to notice: the odds ratios are 16.88 per grade point of GPA (1.42 to 200.6), 1.10 per point of the entry test (0.83 to 1.45) and 10.79 for the new method (1.34 to 86.9): intervals this wide are what 32 students and 11 events give. The probability change from the method depends on the student (0.107 to 0.563 at the mean GPA, 0.452 to 0.899 at 3.8) while the odds ratio does not, and the risk ratio goes from 5.28 to 1.99.

### Workflow 3: Perfect Separation

```python
import warnings

import numpy as np
import statsmodels.api as sm
from sklearn.datasets import load_iris
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss

iris = load_iris()
mask = iris.target < 2                                   # setosa against versicolor
petal = iris.data[mask, 2]                               # petal length in cm
y = iris.target[mask]
print(f"{len(y)} flowers; petal length of setosa {petal[y == 0].min():.1f} to {petal[y == 0].max():.1f} cm, of versicolor {petal[y == 1].min():.1f} to {petal[y == 1].max():.1f} cm: a gap, so one threshold separates them")

print("\nmaximum likelihood (statsmodels):")
with warnings.catch_warnings(record=True) as caught:
    warnings.simplefilter("always")
    try:
        fit = sm.Logit(y, sm.add_constant(petal)).fit(disp=0, maxiter=100)
        print(f"  slope {fit.params[1]:.1f}, mean log-loss {-fit.llf / len(y):.2e}, converged: {fit.mle_retvals['converged']}")
    except Exception as err:                              # newer statsmodels raise an error for perfect separation
        print("  raised", type(err).__name__ + ":", str(err)[:90])
    for w in caught[:2]:
        print("  warning:", w.category.__name__, "-", str(w.message)[:90])

print("\nthe slope statsmodels reports depends on how many iterations it was allowed:")
warnings.filterwarnings("ignore")
for iterations in (10, 30, 100, 300, 1000):
    fit = sm.Logit(y, sm.add_constant(petal)).fit(disp=0, maxiter=iterations)
    print(f"  maxiter {iterations:5d}: slope {fit.params[1]:6.2f}, converged: {fit.mle_retvals['converged']}")

print("\nscikit-learn, with a penalty alpha on the squared weights (alpha = 1 / C in older versions); the weight that minimises the penalised loss:")
print(f"{'alpha':>10s} {'slope':>9s} {'intercept':>10s} {'mean log-loss':>14s} {'threshold (cm)':>15s}")
warnings.filterwarnings("ignore")
for alpha in (1e-6, 1e-4, 1e-2, 1, 100):
    m = LogisticRegression(alpha=alpha, max_iter=100000, tol=1e-12).fit(petal.reshape(-1, 1), y)
    w, b = m.coef_[0][0], m.intercept_[0]
    print(f"{alpha:10.0e} {w:9.2f} {b:10.2f} {log_loss(y, m.predict_proba(petal.reshape(-1, 1))[:, 1]):14.2e} {-b / w:15.2f}")

print("\nthe loss of a line through the gap, as the weight grows (the intercept sits in the middle of the gap, at 2.45 cm):")
for slope in (1, 2, 5, 10, 20, 50):
    z = slope * (petal - 2.45)
    print(f"  slope {slope:3d}: mean log-loss {np.mean(np.log1p(np.exp(-np.where(y == 1, z, -z)))):.3e}")
```

**Observed output:**

```text
100 flowers; petal length of setosa 1.0 to 1.9 cm, of versicolor 3.0 to 5.1 cm: a gap, so one threshold separates them

maximum likelihood (statsmodels):
  slope 37.6, mean log-loss 2.98e-11, converged: False
  warning: PerfectSeparationWarning - Perfect separation or prediction detected, parameter may not be identified
  warning: PerfectSeparationWarning - Perfect separation or prediction detected, parameter may not be identified

the slope statsmodels reports depends on how many iterations it was allowed:
  maxiter    10: slope  11.79, converged: False
  maxiter    30: slope  33.67, converged: False
  maxiter   100: slope  37.62, converged: False
  maxiter   300: slope  39.93, converged: False
  maxiter  1000: slope  42.22, converged: False

scikit-learn, with a penalty alpha on the squared weights (alpha = 1 / C in older versions); the weight that minimises the penalised loss:
     alpha     slope  intercept  mean log-loss  threshold (cm)
     1e-06     20.49     -50.57       3.69e-07            2.47
     1e-04     13.20     -32.79       2.27e-05            2.48
     1e-02      7.11     -18.10       1.03e-03            2.55
     1e+00      2.90      -7.89       2.99e-02            2.72
     1e+02      0.47      -1.33       4.22e-01            2.85

the loss of a line through the gap, as the weight grows (the intercept sits in the middle of the gap, at 2.45 cm):
  slope   1: mean log-loss 2.425e-01
  slope   2: mean log-loss 8.900e-02
  slope   5: mean log-loss 6.376e-03
  slope  10: mean log-loss 1.776e-04
  slope  20: mean log-loss 5.179e-07
  slope  50: mean log-loss 3.420e-14
```

What to notice: statsmodels warns of perfect separation and reports a slope that depends on the iteration limit (11.79 at 10, 42.22 at 1,000); with a penalty the slope is finite and decreases as the penalty grows (20.49, 13.20, 7.11, 2.90, 0.47 for `alpha` from $10^{-6}$ to 100) while the threshold stays in the gap (2.47 to 2.85 cm).

### Workflow 4: Solvers, Iterations and Scale

```python
import warnings

import numpy as np
import statsmodels.api as sm
from sklearn.exceptions import ConvergenceWarning
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

rows = np.array([[float(v) for v in line.split()] for line in open("o-ring-erosion-or-blowby.data")])
temp, y = rows[:, 2].reshape(-1, 1), (rows[:, 1] > 0).astype(float)
exact = sm.Logit(y, sm.add_constant(temp)).fit(disp=0).params          # the maximum-likelihood answer, for comparison
print(f"maximum likelihood (statsmodels): intercept {exact[0]:.4f}, slope {exact[1]:.5f}\n")

def run(label, X, solver, max_iter, transform=None):
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        m = LogisticRegression(alpha=0, solver=solver, max_iter=max_iter, tol=1e-8).fit(X, y)
    slope = m.coef_[0][0] / (transform.scale_[0] if transform is not None else 1.0)
    intercept = m.intercept_[0] - (m.coef_[0][0] * transform.mean_[0] / transform.scale_[0] if transform is not None else 0.0)
    warned = "ConvergenceWarning" if any(issubclass(w.category, ConvergenceWarning) for w in caught) else "converged"
    print(f"{label:34s} {solver:16s} iterations {int(m.n_iter_[0]):4d} (limit {max_iter:5d})  {warned:18s} intercept {intercept:8.4f} slope {slope:9.5f}")

scaler = StandardScaler().fit(temp)
print("temperature in degrees Fahrenheit (53 to 81), as measured:")
for solver in ("lbfgs", "newton-cholesky", "newton-cg"):
    run("  as measured", temp, solver, 100)
run("  as measured, limit of 10", temp, "lbfgs", 10)
print("temperature standardised (mean 0, spread 1), then the weights mapped back to degrees:")
for solver in ("lbfgs", "newton-cholesky", "newton-cg"):
    run("  standardised", scaler.transform(temp), solver, 100, transform=scaler)
run("  standardised, limit of 10", scaler.transform(temp), "lbfgs", 10, transform=scaler)
```

**Observed output:**

```text
maximum likelihood (statsmodels): intercept 15.0429, slope -0.23216

temperature in degrees Fahrenheit (53 to 81), as measured:
  as measured                      lbfgs            iterations   20 (limit   100)  converged          intercept  15.0429 slope  -0.23216
  as measured                      newton-cholesky  iterations    5 (limit   100)  converged          intercept  15.0429 slope  -0.23216
  as measured                      newton-cg        iterations   15 (limit   100)  converged          intercept  15.0429 slope  -0.23216
  as measured, limit of 10         lbfgs            iterations   10 (limit    10)  ConvergenceWarning intercept   4.8597 slope  -0.09257
temperature standardised (mean 0, spread 1), then the weights mapped back to degrees:
  standardised                     lbfgs            iterations    8 (limit   100)  converged          intercept  15.0429 slope  -0.23216
  standardised                     newton-cholesky  iterations    5 (limit   100)  converged          intercept  15.0429 slope  -0.23216
  standardised                     newton-cg        iterations    5 (limit   100)  converged          intercept  15.0429 slope  -0.23216
  standardised, limit of 10        lbfgs            iterations    8 (limit    10)  converged          intercept  15.0429 slope  -0.23216
```

What to notice: all solvers reach the same answer when they are allowed to converge. With the temperature as measured, `lbfgs` needs 20 iterations and, cut off at 10, returns -0.09257 with a warning; standardised, it needs 8 and the same limit is enough.

---

## 5. Hands-On Exercises

1. **Odds and probability.** Use the fitted log-odds $15.0429 - 0.23216 \times$ temperature. Give the probability and the odds at 65 °F, and the odds ratio for 5 °F colder.
2. **One Newton step.** One observation, $x = 2$, $y = 1$, one weight $w$ and no intercept, starting at $w = 0$. Give the predicted probability, the gradient and the Hessian of the log-loss, and the weight after one Newton step.
3. **Odds ratio to risk ratio.** A weight has odds ratio 3. For a starting probability of 0.05 and of 0.5, what are the new probability and the risk ratio?
4. **Read an interval.** The new teaching method in Workflow 2 has an odds ratio of 10.79 with interval 1.34 to 86.9. How would you report it, and what would you want before acting on it?
5. **A model that never settles.** An unpenalised fit on separable data reports slopes 11.8, 33.7, 37.6, 39.9 and 42.2 after 10, 30, 100, 300 and 1,000 iterations. What is the best weight, and what would you do?
6. **Extrapolation.** The shuttle model gives 0.9996 at 31 °F. What does that number rest on, and what would you tell someone who wanted to rely on it?

<details><summary>Answers</summary>

1. At 65 °F the log-odds are $15.0429 - 15.0904 = -0.0475$, so the odds are $e^{-0.0475} = $ **0.954** and the probability is $0.954/1.954 = $ **0.488**. For 5 °F colder the odds are multiplied by $e^{5 \times 0.23216} = e^{1.1608} = $ **3.19** (the square root of 10.19).
2. $z = wx = 0$, so $\hat{y} = \sigma(0) = $ **0.5**. The gradient of the log-loss is $(\hat{y} - y)x = (0.5 - 1) \times 2 = $ **-1.0**. The Hessian is $\hat{y}(1 - \hat{y})x^2 = 0.25 \times 4 = $ **1.0**. Newton's step: $w^{(1)} = 0 - 1.0^{-1} \times (-1.0) = $ **1.0**; the new prediction is $\sigma(2) = 0.881$.
3. Starting at 0.05 (odds 0.0526): new odds 0.1579, new probability **0.136**, risk ratio **2.73**. Starting at 0.5 (odds 1): new odds 3, new probability **0.75**, risk ratio **1.5**. An odds ratio of 3 is a risk ratio of about 3 only when the outcome is rare.
4. "The odds of improving are about 11 times higher with the new method, with GPA and entry score held fixed (95% interval 1.3 to 87)". The interval says the data are compatible with a modest and an enormous effect. Before acting: more students, a check on how students were assigned to the method (the 32 are not a randomised trial in this lesson), and the probability change for the students you care about (from 0.107 to 0.563 at the mean GPA).
5. There is no best weight: the classes are separated, so the loss keeps falling as the slope grows and the optimizer stops when it runs out of iterations. Add an $\ell_2$ penalty (it gives 7.11 at `alpha` 0.01 and 2.90 at 1, Workflow 3), choose its strength by cross-validation, and check whether a feature leaks the label.
6. It rests on a sigmoid being extended 22 °F below the coldest flight (53 °F): the shape of the curve there is an assumption, not an observation. The Wald 95% interval for the probability at 31 °F is 0.48 to nearly 1, and it assumes the sigmoid shape holds there. Say what the data show (every flight below 65 °F had distress) and that the number at 31 °F is an extrapolation.

</details>

### Independent Challenge

Take the breast-cancer table of scikit-learn (`load_breast_cancer`) and choose three columns. (a) Fit an unpenalised logistic regression (`alpha=0`) with statsmodels on the raw columns and on the standardised columns, and compare the log-likelihoods and the odds ratios per standard deviation. (b) Compare the default `LogisticRegression()` on the same standardised columns with `alpha=0`: how different are the weights? (c) Write two sentences on what you would tell a clinician about "the odds ratio for column 2".

---

## 6. Common Mistakes and Troubleshooting

### Anti-Pattern 1: Using Linear Regression and Squared Error for a Yes-or-No Outcome

A line on 0 and 1 leaves $[0, 1]$ (1.75 at 31 °F and -0.12 at 81 °F in the shuttle data) and cannot report a probability. Squared error on a sigmoid has a gradient that vanishes for confident mistakes (405 times smaller at log-odds -6). Use log-loss.

### Anti-Pattern 2: Quoting an Odds Ratio as "Times as Likely"

An odds ratio is the ratio of odds. At a base rate of 0.23 an odds ratio of 10.19 is a risk ratio of 3.27; at 0.50 an odds ratio of 3 is a risk ratio of 1.5. Say "odds", or report the probabilities.

### Anti-Pattern 3: Ignoring Separation

Weights in the tens or hundreds, a `ConvergenceWarning`, standard errors in the thousands, or a loss near zero on the training data are the signs. Add a penalty, collect more data, or check for a feature that leaks the label.

### Anti-Pattern 4: Forgetting That the Library Penalises by Default

In scikit-learn 1.10, `LogisticRegression()` has `alpha=1.0`: its weights are not the maximum-likelihood weights (slope -0.22950 against -0.23216), and its odds ratios are not those of an unpenalised fit. Say so, or set `alpha=0` when you want maximum likelihood.

### Anti-Pattern 5: Unscaled Features and an Early Stop

A solver with an iteration limit and features on very different scales can stop before it converges and return a wrong answer with only a warning (-0.09257 against -0.23216 at 10 iterations). Standardise the features, and treat a `ConvergenceWarning` as an error.

### Anti-Pattern 6: Trusting the Curve Outside the Data

A sigmoid is flat and confident far from the data (0.9996 at 31 °F). Check the range of the inputs, and report a range or refuse to answer outside it.

---

## 7. Operational Validation Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: Your logistic regression has a weight of 38 and a standard error of 5,000. What do you do?</strong></summary>

Suspect separation: some feature, or a combination, splits the classes. Check the training accuracy and log-loss (close to 0), the weight's dependence on the iteration limit (Workflow 3), and the feature's definition (is it computed from the label?). Then add an $\ell_2$ penalty, choose its strength by cross-validation, and do not report the unpenalised odds ratio.

</details>

<details><summary><strong>Checkpoint 2: Your model's odds ratio for a feature is 2.0. A colleague says "the probability doubles". Are they right?</strong></summary>

Only when the event is rare. At a starting probability of 0.5 the probability goes to 0.667 (risk ratio 1.33); at 0.95 to 0.974 (1.03); at 0.01 to 0.0198 (1.98). Ask for the base rate, and state the new probability for it.

</details>

### Checkpoint Quiz

1. What does logistic regression model as a linear function of the features?
2. Why is the log-loss convex in the weights, and why is that useful?
3. What is an odds ratio of $e^{w_j}$ the ratio of, and when is it close to a risk ratio?
4. What goes wrong when a feature separates the classes, and how do you fix it?
5. What does `LogisticRegression()` in scikit-learn 1.10 do that a maximum-likelihood fit does not?

<details><summary>Answers</summary>

1. The log-odds, $\ln\big(p/(1 - p)\big)$.
2. Its Hessian is $\frac{1}{n}X^TSX$ with $S = \operatorname{diag}(p_i(1 - p_i)) \ge 0$, which is positive semi-definite, so every local minimum is global and Newton's method or gradient descent cannot get stuck.
3. The ratio of the odds after and before a one-unit increase, holding the other features fixed. It is close to the risk ratio only when the starting probability is small.
4. The loss decreases for ever as the weights grow, so there is no finite minimum and the optimizer reports where it stopped. Add an $\ell_2$ penalty (and check for leakage).
5. It adds an $\ell_2$ penalty by default (`alpha=1.0`), so the weights are shrunk towards zero; `alpha=0` removes it.

</details>

---

## 8. Interview Practice

> [!interview]
> Explain logistic regression to someone who knows linear regression. Why not just use linear regression on 0 and 1?

<details><summary>What a strong answer covers</summary>

- The model is linear in the log-odds and the sigmoid turns that into a probability; the weights are fitted by maximum likelihood, which is minimising log-loss.
- A line on 0 and 1 gives numbers outside $[0, 1]$ (1.75 at 31 °F, -0.12 at 81 °F in the shuttle data), is not a likelihood, and squared error on a sigmoid has a gradient that vanishes for confident mistakes.
- Log-loss is convex, so the fit is reliable; Newton's method (IRLS) converges in a few steps (4 to 5 on the shuttle data).

</details>

> [!interview]
> A product manager asks what an odds ratio of 2.5 means for a feature. What do you say?

<details><summary>What a strong answer covers</summary>

- Each unit of the feature multiplies the odds of the outcome by 2.5, with the other features held fixed. It is not "2.5 times as likely": the change in probability depends on where you start (0.05 to 0.116, a risk ratio of 2.3; 0.5 to 0.714, 1.43).
- Give the interval, and the probabilities for the situation that matters.
- Mention that the weight is conditional on the other features in the model, and that correlated features share the effect.

</details>

> [!interview]
> Your logistic regression returns weights in the hundreds and a convergence warning. Diagnose it.

<details><summary>What a strong answer covers</summary>

- Perfect or near-perfect separation (or a near-constant feature, or unscaled features and an early stop). Check the training log-loss, the dependence of the weight on the iteration limit (11.8 to 42.2 in the iris example) and the feature definitions for leakage.
- Fix: a penalty (L2, chosen by cross-validation), more data, or removing the leaking feature; standardise the features.
- Say that the standard errors and odds ratios of the unpenalised fit are meaningless in that case.

</details>

> [!interview]
> Why is logistic regression still used in regulated settings when gradient boosting scores higher?

<details><summary>What a strong answer covers</summary>

- Each weight is a stated, signed effect on the log-odds, with an interval, and the model is a probability that can be checked for calibration (Module 01.06). In the US, lenders must give specific reasons for refusing credit (Regulation B under the Equal Credit Opportunity Act), and a weight maps to a reason; confirm the exact requirements with your compliance team.
- A small gain in a ranking metric has to be weighed against being able to explain, audit and monitor the model. Mention that explanations of boosted trees exist (Track 13 of this course) but are a different kind of evidence.
- Do not claim more than you can show: say what you measured.

</details>

### Senior Drills

1. **Show that the log-loss of a logistic model is convex.** *Hint: compute the Hessian.*
2. **Show that with a perfectly separating direction, the unpenalised loss has no minimum, and that adding $\frac{\alpha}{2n}\|w\|^2$ gives a unique finite minimiser.**
3. **Show that $\sigma(z)(1 - \sigma(z)) \le 1/4$ and use it to bound the step of gradient descent.** *Hint: the largest eigenvalue of the Hessian.*

<details><summary>Answers</summary>

1. With $p_i = \sigma(z_i)$, $z_i = w^Tx_i + b$, the gradient is $\frac{1}{n}\sum_i (p_i - y_i)x_i$ and the Hessian is $\frac{1}{n}\sum_i p_i(1 - p_i)x_ix_i^T$. For any vector $v$, $v^T H v = \frac{1}{n}\sum_i p_i(1 - p_i)(x_i^Tv)^2 \ge 0$, so $H \succeq 0$ and $J$ is convex. It is strictly convex when the $x_i$ span the space and all $p_i \in (0, 1)$.
2. Let labels be $\pm 1$ and $y_ix_i^Tw_0 > 0$ for all $i$. On the ray $w = tw_0$ every term of the loss is $\ln(1 + e^{-t\,y_ix_i^Tw_0})$, which decreases to 0 as $t \to \infty$ but is positive for every finite $t$: the infimum is 0 and is not attained. With the penalty, $J_\alpha(w) = J(w) + \frac{\alpha}{2n}\|w\|^2$ is the sum of a convex function and a strictly convex one, hence strictly convex, and $J_\alpha(w) \to \infty$ as $\|w\| \to \infty$, so it has a minimiser, and by strict convexity it is unique. In one dimension with one point, $\ln(1 + e^{-w}) + \frac{\alpha}{2n}w^2$: the derivative $-(1 - \sigma(w)) + \frac{\alpha}{n}w$ is increasing, from $-1$ to $\infty$, so it has exactly one zero, at a finite $w$.
3. $\sigma' = \sigma(1 - \sigma)$ is a product $u(1 - u)$ with $u \in (0, 1)$, maximised at $u = 1/2$ where it is $1/4$. So $S \preceq \frac{1}{4}I$ and $H = \frac{1}{n}X^TSX \preceq \frac{1}{4n}X^TX$: the largest eigenvalue of the Hessian is at most $\lambda_{\max}(X^TX)/(4n)$. Gradient descent with a step below $2/\lambda_{\max}(H)$ converges (Module 01), so a step of $4n/\lambda_{\max}(X^TX)$ or less is safe whatever the weights are.

</details>

---

## Further Reading and Sources

- [Dalal, Fowlkes and Hoadley, "Risk Analysis of the Space Shuttle: Pre-Challenger Prediction of Failure", *Journal of the American Statistical Association* 84(408):945 to 957 (1989)](https://doi.org/10.1080/01621459.1989.10478858) (Crossref-confirmed record; the publisher blocks automatic access, so read it in a browser).
- [UCI Machine Learning Repository, Challenger USA Space Shuttle O-Ring](https://archive.ics.uci.edu/dataset/92/challenger+usa+space+shuttle+o+ring): the 23 flights of every number in this lesson (the "erosion or blow-by" file).
- [scikit-learn, `LogisticRegression`](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.LogisticRegression.html) and the [user guide on logistic regression](https://scikit-learn.org/stable/modules/linear_model.html#logistic-regression): the objective of section 2, `alpha` (the older `C` is its inverse) and the solvers of Workflow 4.
- [statsmodels, `Logit`](https://www.statsmodels.org/stable/generated/statsmodels.discrete.discrete_model.Logit.html) and the [Spector dataset](https://www.statsmodels.org/stable/datasets/generated/spector.html): the maximum-likelihood fit, Wald intervals and the economics-students data of Workflow 2 (Spector and Mazzeo 1980, as used in Greene's *Econometric Analysis*).
- [Hastie, Tibshirani and Friedman, *The Elements of Statistical Learning*, chapter 4](https://web.stanford.edu/~hastie/ElemStatLearn/): logistic regression, IRLS and its relation to linear discriminant analysis.
- [scikit-learn toy datasets: iris](https://scikit-learn.org/stable/datasets/toy_dataset.html): the 100 setosa and versicolor flowers of the separation example.

## Cheat Sheet

> [!cheatsheet] Logistic regression and odds ratios
> ### The moves
> - `LogisticRegression(alpha=0)` is maximum likelihood; the default `alpha=1.0` is penalised (scikit-learn 1.10).
> - `make_pipeline(StandardScaler(), LogisticRegression(alpha=...))` scales and fits as one object.
> - `np.exp(model.coef_)` gives odds ratios per unit; multiply the weight by the spread first for per-standard-deviation ratios.
> - `sm.Logit(y, sm.add_constant(X)).fit()` gives standard errors, `conf_int()` and `llr_pvalue`.
> - `predict_proba(X)[:, 1]` for probabilities; `log_loss(y, p)` for the score.
>
> ### Decide
> - Probability needed, and weights that must be explained: logistic regression first.
> - Weights huge or the fit warns: suspect separation; add a penalty and check for leakage.
> - Quote probabilities for the case that matters, and odds ratios only as odds.
> - Input outside the training range: refuse or show a range, not a confident number.
>
> ### Numbers worth remembering
> - Shuttle: 7 of 23 flights with distress; 4 of 4 below 65 °F, 3 of 19 at 65 °F or more.
> - Fit: log-odds = 15.0429 - 0.23216 T; odds ratio 10.19 per 10 °F colder (1.22 to 85.03).
> - Log-loss 0.4416 against 0.6145 for the constant; 20 of 23 called right against 16.
> - Newton: 4 steps to within 1e-6; gradient descent with step 1/λmax: 18.
> - Odds ratio 2 is a risk ratio of 2.00 at p = 0.001, 1.33 at 0.5, 1.03 at 0.95.
> - Iris separation: slope 11.79, 33.67, 37.62, 39.93, 42.22 at 10, 30, 100, 300, 1000 iterations.
>
> ### Traps
> - Linear regression on 0 and 1: 1.746 at 31 °F, -0.123 at 81 °F.
> - "Odds ratio 3 means 3 times as likely": risk ratio 2.73 at p = 0.05, 1.5 at 0.5.
> - Separation: a weight that grows with the iteration limit.
> - Default penalty: slope -0.22950 against -0.23216 unpenalised.
> - Unscaled features and a low `max_iter`: slope -0.09257 with a warning.
>
> ### Before you ship
> - [ ] Odds ratios reported with intervals and the number of events.
> - [ ] Penalty chosen on purpose (`alpha`) and stated.
> - [ ] No separation or leaking feature; no `ConvergenceWarning` left.
> - [ ] Inputs checked against the training range at serving time.
> - [ ] Calibration checked (Module 01.06) if the probabilities are used.

## Next

Continue to **[Module 05: Multiclass Classification: Softmax and One-vs-Rest](../05-multiclass-softmax-and-one-vs-rest/README.md)**, which extends the sigmoid to more than two classes: one score per class, and a softmax that turns the scores into probabilities that add up to one.

[← Previous Module](../03-regularization-ridge-lasso-and-elasticnet/README.md) | [Track Overview](../README.md) | [Next Module →](../05-multiclass-softmax-and-one-vs-rest/README.md)
