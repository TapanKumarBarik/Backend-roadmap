# Module 01: Gradient Descent and Conditioning for Linear Regression

> **Prerequisites:** [Track 03, Module 00: Ordinary Least Squares and the Normal Equation](../00-ordinary-least-squares-and-normal-equation/README.md) and [Track 02, Module 05: Gradient Descent, SGD, Momentum and Adam](../../02-math-for-machine-learning/05-gradient-descent-sgd-momentum-and-adam/README.md)  
> **Estimated Reading Time:** 70 minutes  
> **Target Audience:** Learners who have fitted a line with a formula and now want the other way to fit it, the one that scales to models with no formula: data scientists and ML engineers, and backend engineers who will run training jobs

> [!TIP]
> **The Golden Rule of Gradient Descent on a Linear Model:** **Put every feature on a common scale before you walk downhill, and never take a step larger than $2/\lambda_{\max}$.** The steepest direction of the loss sets the largest safe step, and the flattest direction sets how many steps you need, so the *units of your columns* decide whether the walk takes three steps or never ends. On the same 442 patients, the formula says about 3,000 steps with standardised columns and about 360 million with the columns as measured.

---

## Why This Matters

Module 00 found the line in one jump, with a formula. Gradient descent finds the same line by walking down the bowl of squared error one step at a time, which is how nearly every large model is trained, including the ones that have no formula at all. A straight line is the one place where that walk can be analysed to the last digit: the bowl is exactly quadratic, its curvature never changes, and a formula tells you how many steps you will need *before you take the first one*. That formula has an input that most people never look at: **the units of the columns.**

**Same data, same algorithm, different units (measured for this lesson).** Take the 442 diabetes patients of Module 00, with their ten measurements in the units they were recorded in (age in years, blood pressure in mmHg, serum values in mg/dl). With the columns standardised, gradient descent cuts the error a million-fold in about 3,000 steps. With the columns as measured, the same formula says about 360 million steps; a run of 200,000 steps leaves 94% of the error. And scikit-learn's `SGDRegressor`, with its default settings and the raw columns, returns predictions that are wrong by about $2.4 \times 10^{13}$ and raises no warning at all (Workflow 2). Nothing changed except the units.

**What the people who built the field wrote down (LeCun, Bottou, Orr and Müller, 1998).** In "Efficient BackProp" they give three rules for the inputs of a model trained by gradient descent: the average of each input should be close to zero; the inputs should be scaled so that their covariances are about the same; and they should be uncorrelated if possible. Their reason is this lesson's reason: the curvature of the loss, not the number of examples, decides how fast the walk goes. The scikit-learn user guide says it in one line: "Stochastic Gradient Descent is sensitive to feature scaling, so it is highly recommended to scale your data." The three rules are also the structure of this module: remove the mean, scale, and then see what scaling cannot fix, which is correlation between columns. The Longley data of Module 00 is the real case for that last step.

What you will be able to do after this module:

- Walk down the loss of a linear model by hand, and say why the error shrinks by exactly the factor you computed.
- Compute the largest safe step size and the number of steps from the data, before running anything.
- Say what centring and scaling do to the curvature, and what they cannot do.
- Read a run (diverging, crawling, noisy, finished) and fix it, and stop trusting a loss curve alone.
- Choose between gradient descent and the normal equations, with numbers.

---

## 1. Build It Up: From Five Points to the Step-Size Rule

### 1.1 By Hand: The Walk

Module 00 fitted the five points $(1, 2), (2, 3), (3, 5), (4, 4), (5, 6)$ with formulas and got $\hat{y} = 1.3 + 0.9x$. Now find the same line by walking. The score of a line $\hat{y} = b + wx$ is the **mean squared error**

$$J(b, w) = \frac{1}{n}\sum_{i=1}^{n} (b + w x_i - y_i)^2,$$

the RSS of Module 00 divided by $n$ (so the lowest score is $1.9/5 = 0.38$). At any point the **gradient** says which way is uphill; step the other way by a fixed fraction $\eta$ of it (the **step size**, or learning rate) and repeat:

$$b \leftarrow b - \eta\,\frac{\partial J}{\partial b}, \qquad w \leftarrow w - \eta\,\frac{\partial J}{\partial w}, \qquad \frac{\partial J}{\partial b} = \frac{2}{n}\sum_i (\hat{y}_i - y_i), \quad \frac{\partial J}{\partial w} = \frac{2}{n}\sum_i x_i (\hat{y}_i - y_i)$$

These are the two sums the normal equations set to zero: the walk stops where the formula of Module 00 begins.

Start at $b = w = 0$ and make one choice that will matter later: **subtract the mean from $x$ first**, so $x' = x - 3 = -2, -1, 0, 1, 2$. At the start $\hat{y} = 0$, so

$$\frac{\partial J}{\partial b} = \frac{2}{5}(-2 - 3 - 5 - 4 - 6) = -8, \qquad \frac{\partial J}{\partial w} = \frac{2}{5}\big((-2)(-2) + (-1)(-3) + 0 + (1)(-4) + (2)(-6)\big) = \frac{2}{5}(-9) = -3.6$$

With $\eta = 1/3$ the first step lands on $b = 8/3 = 2.667$ and $w = 1.2$. The program in section 1.4 repeats the step and prints a table; the five rows below are its output. In these coordinates the minimum is at $b = 4$ (the mean of $y$) and $w = 0.9$ (the slope of Module 00):

| step | intercept $b$ | slope $w$ | error left |
| ---: | ---: | ---: | ---: |
| 0 | 0.0000 | 0.0000 | 1.00000 |
| 1 | 2.6667 | 1.2000 | 0.33333 |
| 2 | 3.5556 | 0.8000 | 0.11111 |
| 3 | 3.8519 | 0.9333 | 0.03704 |
| 4 | 3.9506 | 0.8889 | 0.01235 |

("Error left" is $\sqrt{J - J_{\min}}$ as a fraction of its starting value.) Two things to see. The intercept creeps up on 4 from below, its gap multiplied by exactly $1/3$ each step ($4 - 2.667 = 1.333$, then $0.444$). The slope *overshoots* to 1.2, comes back to 0.8, overshoots to 0.93, and so on: its gap is multiplied by $-1/3$. Both are $1/3$ in size, so the error left falls by a factor of 3 every step. Why exactly $1/3$? With the mean removed the two coordinates do not interact, and each is a one-dimensional bowl. A bowl with curvature $\lambda$ turns a step $\eta$ into a factor $1 - \eta\lambda$ on the gap. Here the curvatures are 2 for the intercept and 4 for the slope, and $1 - \tfrac{1}{3}\cdot 2 = \tfrac13$, $1 - \tfrac13 \cdot 4 = -\tfrac13$. Section 2 proves it for any number of features.

### 1.2 The Slow Way: The Same Data in Other Units

Now do not remove the mean: use $x = 1, 2, 3, 4, 5$ as measured. The intercept and the slope interact again (the tilted valley of Module 00, section 1.2: a steeper line needs a lower intercept to stay near the middle of the points), and the bowl is a long diagonal oval. Standardise $x$ as well (subtract the mean, divide by the spread $\sqrt{2}$) and the bowl is round. The picture runs ten steps of gradient descent in each of the three coordinate systems, each with the best step size for that system:

![Three contour plots of the squared error for the same five points, each with ten steps of gradient descent drawn on it. As measured, the contours are a long tilted oval with condition number 70, and the path zigzags across it and leaves 0.75 of the error. With the mean of x removed the condition number is 2 and the path reaches the minimum. Standardised, the contours are circles and the path goes straight to the minimum.](images/gd-three-units.svg)

*Same five points, same line at the bottom, three coordinate systems for $x$. Only the shape of the bowl changed, and the shape decides the walk.*

The shape has a number: the **condition number** $\kappa$, the ratio of the largest to the smallest curvature of the bowl (the long axis of an oval is $\sqrt{\kappa}$ times the short one). Section 2 shows that with the best step, the number of steps to shrink the error by a given factor is proportional to $\kappa$. For these five points the formula and a run agree to within a step:

| Five points | $\kappa$ | best step | steps to cut the error a million-fold |
| :--- | ---: | ---: | ---: |
| as measured | 70 | 0.083 | 484 |
| mean removed | 2 | 0.333 | 13 |
| standardised | 1 | 0.5 | 1 |

A step that is perfect in one set of units is wrong in another: the best step is 0.083 as measured and 0.5 standardised, and a step of 0.1 is fatal in the first system and slow in the second. The step size is not a property of the model. It is a property of the model *in these units*.

### 1.3 Try It: Walk the Surface Yourself

The lab below runs gradient descent on a line through either the five points or the 235 Engel households of Module 00 (food spending against income, Belgium, 1857), in the three coordinate systems. It draws the contours of the loss and the path of the walk. Things to try:

- **Five points, "As measured", then "Mean removed", then "Standardised".** Each switch picks the best step for its units. Press "+100 steps" and watch the first one crawl diagonally, the second finish, the third sit on the minimum after one step.
- **Engel, "As measured".** The condition number is $5.7 \times 10^6$: the bowl is a needle, and the walk is a vertical line that goes nowhere. Press "+1,000 steps": after 1,030 steps in all, the error left is still $1 - 3.6 \times 10^{-4}$: the walk has closed about a third of a thousandth of the distance. The readout says about 19.6 million steps are needed for a thousand-fold cut.
- **Then "5% over the limit".** One step size above $2/\lambda_{\max}$ and the error grows without bound: the status line tells you when the numbers overflow.
- **Slide the step size** and watch the "Steps to cut the error" readout move. It comes from the formula of section 2, not from a run, and the run follows it.
- **Click the picture** to start from another point.

<!-- play: gd-contour-lab -->

### 1.4 Run It

The program below is the walk in code: the five-point table of section 1.1, the curvature and the step-size limit in three coordinate systems with the formula checked against runs, three step sizes around the limit, and the Engel households. It keeps only the five averages the loss depends on (for one feature the gradient needs nothing else), so one function serves the five points and the 235 households. It uses only the standard library, so it runs in the page.

```python
"""Gradient descent on a line, by hand and by program.

The loss is J(b, w) = mean((b + w*x - y)^2). For one feature, its gradient and its curvature depend on the data only through five averages, so
the same few lines run on five points and on 235 households. Standard library only, so it runs in the page.
"""
import math


def averages(points):
    n = len(points)
    return {k: sum(f(x, y) for x, y in points) / n for k, f in
            {"mx": lambda x, y: x, "mxx": lambda x, y: x * x, "my": lambda x, y: y, "mxy": lambda x, y: x * y}.items()}


def view(a, kind):
    """The same data with x as measured, with its mean removed, or standardised (mean removed, then divided by its spread)."""
    var = a["mxx"] - a["mx"] ** 2
    c = 0.0 if kind == "as measured" else a["mx"]
    sd = math.sqrt(var) if kind == "standardised" else 1.0
    mean = (a["mx"] - c) / sd
    return {"mean": mean, "spread": var / sd**2, "mxx": var / sd**2 + mean**2, "my": a["my"], "mxy": (a["mxy"] - c * a["my"]) / sd}


def curvature(v):
    """The two eigenvalues of the Hessian [[2, 2m], [2m, 2 mxx]]: the largest sets the speed limit, the ratio sets the pace."""
    hi = (1 + v["mxx"]) + math.hypot(1 - v["mxx"], 2 * v["mean"])
    lo = 4 * v["spread"] / hi
    return lo, hi


def minimum(v):
    w = (v["mxy"] - v["mean"] * v["my"]) / v["spread"]
    return v["my"] - w * v["mean"], w


def error(v, at, theta):
    """The square root of J - J*: how far from the bottom, in the units the loss uses."""
    db, dw = theta[0] - at[0], theta[1] - at[1]
    return math.sqrt(max(db * db + 2 * v["mean"] * db * dw + v["mxx"] * dw * dw, 0.0))


def step(v, theta, eta):
    b, w = theta
    return (b - eta * 2 * (b + w * v["mean"] - v["my"]), w - eta * 2 * (b * v["mean"] + w * v["mxx"] - v["mxy"]))


def steps_formula(kappa, shrink):
    """Steps at the best step size to cut the error by `shrink`, from rho = (kappa - 1) / (kappa + 1)."""
    return 1.0 if kappa < 1 + 1e-9 else math.log(shrink) / -math.log1p(-2 / (kappa + 1))


def steps_run(v, eta, shrink, cap):
    at, theta = minimum(v), (0.0, 0.0)
    target = error(v, at, theta) / shrink
    for t in range(1, cap + 1):
        theta = step(v, theta, eta)
        if error(v, at, theta) <= target:
            return t
    return None


FIVE = [(1, 2), (2, 3), (3, 5), (4, 4), (5, 6)]
five = averages(FIVE)

# 1. By hand: the five points with x centred, step 1/3. The two curvatures are 2 and 4, so each step multiplies the intercept's error by 1/3 and the slope's by -1/3.
v = view(five, "mean removed")
at = minimum(v)
print(f"minimum (intercept, slope): ({at[0]:.4f}, {at[1]:.4f})")
theta = (0.0, 0.0)
print("step  intercept   slope   error left")
e0 = error(v, at, theta)
for t in range(0, 6):
    print(f"{t:4d}  {theta[0]:9.4f}  {theta[1]:6.4f}  {error(v, at, theta) / e0:9.5f}")
    theta = step(v, theta, 1 / 3)

# 2. The same five points in three units: curvature, speed limit, best step, steps to cut the error a million-fold (formula, then a real run).
print()
print("five points      lambda_min lambda_max   kappa  2/lambda_max  best step  steps (formula)  steps (run)")
for kind in ("as measured", "mean removed", "standardised"):
    v = view(five, kind)
    lo, hi = curvature(v)
    best = 2 / (hi + lo)
    print(f"{kind:15s} {lo:10.4f} {hi:10.4f} {hi / lo:7.2f} {2 / hi:13.4f} {best:10.4f} {steps_formula(hi / lo, 1e6):16.1f} {steps_run(v, best, 1e6, 100000):12d}")

# 3. Too big a step: 95%, 100% and 105% of the limit 2/lambda_max, mean removed, 60 steps from the origin.
print()
v = view(five, "mean removed")
lo, hi = curvature(v)
at = minimum(v)
for share in (0.95, 1.0, 1.05):
    theta = (0.0, 0.0)
    for _ in range(60):
        theta = step(v, theta, share * 2 / hi)
    print(f"step = {share:.2f} x limit: error after 60 steps = {error(v, at, theta):.3g}  (it started at {e0:.3g})")

# 4. The Engel households (food spending against income, Belgium 1857), as five averages computed from the 235 rows (Workflow 1 recomputes them).
engel = {"mx": 982.4730439931191, "mxx": 1233706.7504169897, "my": 624.1501113133555, "mxy": 743458.4903238474}
print()
print("Engel households   kappa     2/lambda_max   steps to cut the error a million-fold (formula)")
for kind in ("as measured", "mean removed", "standardised"):
    v = view(engel, kind)
    lo, hi = curvature(v)
    print(f"{kind:15s} {hi / lo:10.3g} {2 / hi:14.3g} {steps_formula(hi / lo, 1e6):28,.0f}")
v = view(engel, "as measured")
lo, hi = curvature(v)
at, theta = minimum(v), (0.0, 0.0)
e0 = error(v, at, theta)
for _ in range(100000):
    theta = step(v, theta, 2 / (hi + lo))
print(f"after 100,000 steps at the best step, as measured: {error(v, at, theta) / e0:.3f} of the error is left")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
minimum (intercept, slope): (4.0000, 0.9000)
step  intercept   slope   error left
   0     0.0000  0.0000    1.00000
   1     2.6667  1.2000    0.33333
   2     3.5556  0.8000    0.11111
   3     3.8519  0.9333    0.03704
   4     3.9506  0.8889    0.01235
   5     3.9835  0.9037    0.00412

five points      lambda_min lambda_max   kappa  2/lambda_max  best step  steps (formula)  steps (run)
as measured         0.3381    23.6619   69.99        0.0845     0.0833            483.4          484
mean removed        2.0000     4.0000    2.00        0.5000     0.3333             12.6           13
standardised        2.0000     2.0000    1.00        1.0000     0.5000              1.0            1

step = 0.95 x limit: error after 60 steps = 0.00229  (it started at 4.2)
step = 1.00 x limit: error after 60 steps = 1.27  (it started at 4.2)
step = 1.05 x limit: error after 60 steps = 388  (it started at 4.2)

Engel households   kappa     2/lambda_max   steps to cut the error a million-fold (formula)
as measured       5.67e+06       8.11e-07                   39,164,479
mean removed      2.68e+05       3.73e-06                    1,854,411
standardised             1              1                            1
after 100,000 steps at the best step, as measured: 0.965 of the error is left
```

What to notice:

- **The table of section 1.1**, and the minimum at (4, 0.9) in these coordinates.
- **The formula predicts the run.** Steps to cut the error a million-fold: 483.4 by the formula and 484 by a run for the five points as measured; 12.6 and 13 with the mean removed; 1 and 1 standardised. The curvatures are 0.34 and 23.66 as measured (so $\kappa = 70$, and the speed limit $2/\lambda_{\max}$ is 0.0845), 2 and 4 with the mean removed, and 2 and 2 standardised.
- **The step-size cliff.** At 95% of the limit the error falls to 0.0023 in 60 steps. At exactly the limit the steep direction is multiplied by $-1$ every step: it neither grows nor shrinks, and 1.27 of the error stays for ever. At 105% of the limit it grows, to 388 after 60 steps.
- **Engel, from five averages.** As measured, $\kappa = 5.67 \times 10^6$ and the limit is $8.1 \times 10^{-7}$; the formula says 39 million steps, and after 100,000 steps at the best step 0.965 of the error is left. With the mean removed it is 1.85 million steps. Standardised, one step.

### 1.5 From One Feature to Many

With a column of ones and $d - 1$ features, the same two formulas become one:

$$\nabla J(w) = \frac{2}{n}\,X^T (Xw - y), \qquad H = \nabla^2 J = \frac{2}{n}\,X^T X$$

The first is the sum of the two lines above, written for any $d$. The second is the new fact: **the curvature of the loss of a linear model is constant**. It does not depend on where you are, so one matrix $H$, and its eigenvalues, tell you everything about the walk. A step costs two matrix-vector products, $O(nd)$, and needs no more memory than the weights and the gradient, $O(d)$. Note also that $\nabla J$ depends on the data only through $X^T X$ and $X^T y$, the quantities of the normal equations; the programs below use that. Section 5 asks when you would rather not form them.

---

## 2. The Mathematics: Gradient, Curvature, Step Size and Noise

### MSE Loss and Gradient Derivation

Let $X \in \mathbb{R}^{n \times d}$ be the design matrix and $y \in \mathbb{R}^n$ the continuous target vector. The Mean Squared Error loss is:

$$J(w) = \frac{1}{n} \sum_{i=1}^n \left( x_i^T w - y_i \right)^2 = \frac{1}{n} \|Xw - y\|_2^2$$

Expanding into matrix form:

$$J(w) = \frac{1}{n} (Xw - y)^T (Xw - y) = \frac{1}{n} \left( w^T X^T X w - 2 w^T X^T y + y^T y \right)$$

Applying the vector calculus rules for linear and quadratic forms:
- $\nabla_w (w^T A w) = 2 A w$ (for symmetric $A = X^T X$)
- $\nabla_w (w^T b) = b$ (where $b = X^T y$)

We obtain the exact analytical gradient:

$$\nabla_w J(w) = \frac{2}{n} X^T X w - \frac{2}{n} X^T y = \frac{2}{n} X^T (Xw - y)$$

Notice that $(Xw - y) = \hat{y} - y$ is the $n$-dimensional residual vector. The gradient is simply the feature matrix $X^T$ multiplied by the error vector, normalized by the sample count $\frac{2}{n}$.

### The Hessian and Lipschitz Smoothness

The second derivative (Hessian matrix) of the MSE loss with respect to $w$ is constant everywhere:

$$H = \nabla_w^2 J(w) = \frac{2}{n} X^T X \in \mathbb{R}^{d \times d}$$

Because $H$ is constant, the gradient $\nabla J(w)$ is **Lipschitz continuous** with Lipschitz constant $L$:

$$\|\nabla J(w_1) - \nabla J(w_2)\|_2 \le L \|w_1 - w_2\|_2 \quad \forall w_1, w_2 \in \mathbb{R}^d$$

By Taylor expansion of the gradient:
$$\nabla J(w_1) - \nabla J(w_2) = H (w_1 - w_2)$$
Taking Euclidean norms:
$$\|H (w_1 - w_2)\|_2 \le \|H\|_2 \|w_1 - w_2\|_2 = \lambda_{\max}(H) \|w_1 - w_2\|_2$$

Therefore, the **Lipschitz constant** of the gradient is the maximum eigenvalue of the Hessian:

$$L = \lambda_{\max}(H) = \lambda_{\max}\left(\frac{2}{n} X^T X\right) = \frac{2}{n} \sigma_{\max}(X)^2$$

### Exact Learning Rate Bounds for Convergence

Standard Batch Gradient Descent updates the parameter vector at iteration $t$ via:

$$w^{(t+1)} = w^{(t)} - \eta \nabla J(w^{(t)})$$

Substitute the gradient formula $\nabla J(w) = H (w - w^*)$, where $w^*$ is the global OLS minimum ($H w^* = \frac{2}{n} X^T y$):

$$w^{(t+1)} = w^{(t)} - \eta H (w^{(t)} - w^*)$$

Subtracting the true optimum $w^*$ from both sides yields the **error recurrence equation**:

$$w^{(t+1)} - w^* = (I_d - \eta H)(w^{(t)} - w^*)$$

Unrolling this recurrence for $t$ iterations:

$$w^{(t)} - w^* = (I_d - \eta H)^t (w^{(0)} - w^*)$$

Let $H = Q \Lambda Q^T$ be the spectral decomposition of the symmetric Hessian, where $\Lambda = \text{diag}(\lambda_1, \lambda_2, \dots, \lambda_d)$ with $0 < \lambda_{\min} \le \dots \le \lambda_{\max}$. In the eigenvector coordinate system:

$$(I_d - \eta H)^t = Q (I_d - \eta \Lambda)^t Q^T = Q \begin{bmatrix} (1 - \eta \lambda_1)^t & & 0 \\ & \ddots & \\ 0 & & (1 - \eta \lambda_d)^t \end{bmatrix} Q^T$$

For the parameter error $w^{(t)} - w^*$ to converge to $\mathbf{0}$ as $t \to \infty$, every diagonal term must have an absolute value strictly less than 1:

$$|1 - \eta \lambda_i| < 1 \quad \forall i \in \{1, 2, \dots, d\}$$

Solving this inequality:

$$-1 < 1 - \eta \lambda_i < 1 \implies 0 < \eta \lambda_i < 2 \implies 0 < \eta < \frac{2}{\lambda_i}$$

Because this must hold across all eigenvalues, the upper bound is dictated by the largest eigenvalue $\lambda_{\max}$:

$$\mathbf{Convergence\ Criterion:\ } 0 < \eta < \frac{2}{\lambda_{\max}(H)} = \frac{2}{L}$$

If $\eta \ge \frac{2}{\lambda_{\max}}$, then $(1 - \eta \lambda_{\max}) \le -1$. The term $(1 - \eta \lambda_{\max})^t$ oscillates with expanding magnitude, leading to exponential divergence and numeric `inf` / `NaN`.

**Each direction has its own speed.** The error along eigenvector $i$ is multiplied by $(1 - \eta\lambda_i)$ at every step. The *steepest* direction ($\lambda_{\max}$) decides how large a step you may take: past $2/\lambda_{\max}$ it overshoots by more than it corrects. The *flattest* direction ($\lambda_{\min}$) decides how long you must walk, because with a step that small for it the factor $1 - \eta\lambda_{\min}$ is barely below 1. The five points of section 1 (mean removed) have $\lambda = 2$ and $4$; with $\eta = 1/3$ the factors are $1 - \frac{2}{3} = \frac{1}{3}$ and $1 - \frac{4}{3} = -\frac{1}{3}$, which is why the table in section 1.1 shows the intercept's error shrinking by a third each step and the slope's by a third with a change of sign (it overshoots, then comes back).

### Optimal Step Size and Condition Number

To maximize the asymptotic rate of convergence, we minimize the spectral radius $\rho = \max_i |1 - \eta \lambda_i|$. The worst-case shrinkage occurs at the two extremes: $\lambda_{\min}$ and $\lambda_{\max}$. We balance their convergence rates:

$$1 - \eta \lambda_{\min} = -(1 - \eta \lambda_{\max}) \implies \eta (\lambda_{\max} + \lambda_{\min}) = 2$$

This yields the **theoretically optimal learning rate**:

$$\eta^* = \frac{2}{\lambda_{\max}(H) + \lambda_{\min}(H)}$$

Substituting $\eta^*$ back into the shrinkage factor gives the optimal asymptotic convergence rate:

$$\rho^* = \frac{\lambda_{\max} - \lambda_{\min}}{\lambda_{\max} + \lambda_{\min}} = \frac{\frac{\lambda_{\max}}{\lambda_{\min}} - 1}{\frac{\lambda_{\max}}{\lambda_{\min}} + 1} = \frac{\kappa(H) - 1}{\kappa(H) + 1}$$

where $\kappa(H) = \frac{\lambda_{\max}(H)}{\lambda_{\min}(H)}$ is the condition number of the Hessian.

The number of steps to cut the error by a factor $\varepsilon^{-1}$ is $t = \ln(1/\varepsilon) / \ln(1/\rho^*)$, and for large $\kappa$ that is about $\frac{\kappa}{2}\ln(1/\varepsilon)$: **proportional to the condition number**. For a million-fold cut ($\ln 10^6 = 13.8$):

| Hessian | $\kappa$ | $\rho^*$ | Steps to cut the error a million-fold |
| :--- | ---: | ---: | ---: |
| Nearly round bowl | 1.05 | $0.05/2.05 = 0.024$ | 4 (about 41 times smaller each step) |
| Five points, mean removed | 2 | $1/3$ | 13 (12.6 by the formula, Program A) |
| Five points, as measured | 70 | 0.972 | 484 (483.4 by the formula, Program A) |
| A feature in the thousands | $10^6$ | $0.999998$ | about 6.9 million (1.15 million for a ten-fold cut) |

### What Centring and Scaling Do to the Hessian

Take one feature $x$ with mean $m$ and variance $v$, and a model $\hat{y} = b + wx$. The Hessian of the loss in $(b, w)$ is

$$H = 2\begin{bmatrix} 1 & m \\ m & v + m^2 \end{bmatrix}, \qquad \operatorname{tr} H = 2(1 + v + m^2), \qquad \det H = 4v$$

so its eigenvalues are about $\lambda_{\max} \approx \operatorname{tr} H$ and $\lambda_{\min} \approx \det H / \operatorname{tr} H$, and

$$\kappa(H) \approx \frac{(1 + v + m^2)^2}{v} \quad \text{(as measured)}$$

The **mean enters squared, and then the ratio is squared again.** For the five points ($m = 3$, $v = 2$) this gives 72 (the exact value is 70); for the Engel incomes ($m = 982$, $v = 268{,}000$) it gives $5.7 \times 10^6$. Now change the coordinates:

- **Remove the mean** ($m = 0$): $H = 2\,\operatorname{diag}(1, v)$. The off-diagonal term vanishes, so the intercept and the slope no longer pull on each other (the tilt of the valley in Module 00 is gone), and $\kappa = \max(1, v)/\min(1, v)$: 2 for the five points, $2.7 \times 10^5$ for Engel. What is left is the mismatch between the intercept's scale (1) and the slope's ($v$).
- **Also divide by the spread** ($m = 0$, $v = 1$): $H = 2I$. Every direction has the same curvature, $\kappa = 1$, and the best step $\eta = 1/2$ lands on the minimum in a single step, for any data with one feature.

With many features the same two moves do the same thing columnwise: centring decouples the intercept from the slopes (the intercept becomes the mean of $y$), and scaling makes every diagonal entry of $X^T X / n$ equal to 1. What scaling cannot remove is correlation *between* features: that is a real property of the data, and the Longley case study shows its size ($\kappa = 12{,}220$ after scaling).

### Mini-batch SGD and the Robbins-Monro Conditions

In production streaming architectures, computing the full gradient over $n = 10^8$ samples is computationally prohibitive. Instead, we compute the stochastic gradient over a mini-batch $\mathcal{B}_t \subset \{1, \dots, n\}$ of size $m \ll n$:

$$g_t = \frac{2}{m} \sum_{i \in \mathcal{B}_t} x_i (x_i^T w^{(t)} - y_i)$$

The mini-batch gradient is an **unbiased estimator** of the full gradient:

$$\mathbb{E}_{\mathcal{B}}[g_t] = \nabla J(w^{(t)})$$

However, $g_t$ contains stochastic sampling variance:

$$\text{Var}(g_t) = \frac{\sigma_{\text{grad}}^2}{m}$$

Because the gradient variance does not vanish at the optimum ($g_t(w^*) \ne \mathbf{0}$ due to mini-batch sampling noise), a constant learning rate leaves the parameters wandering in a noise ball around $w^*$ whose size grows with $\eta$ and shrinks with the batch size $m$ (Workflow 3 measures it). To guarantee almost sure convergence to $w^*$, the learning rate schedule must satisfy the classic **Robbins-Monro conditions**:

1. **Infinite Energy (Sufficient progress to travel any distance):**
   $$\sum_{t=1}^\infty \eta_t = \infty$$
2. **Finite Variance (Damping stochastic gradient noise):**
   $$\sum_{t=1}^\infty \eta_t^2 < \infty$$

A canonical production schedule that satisfies the Robbins-Monro conditions is **inverse-time decay**:

$$\eta_t = \frac{\eta_0}{1 + \alpha \cdot t} \quad \text{or} \quad \eta_t = \frac{\eta_0}{t^\gamma} \quad (\gamma \in (0.5, 1])$$

---

## 3. Real Case Study: Units, Correlation and a Loss That Lies

### 3.1 Longley, Walked Down

The Longley data of Module 00 (16 years of US employment figures, six predictors that rise together, with the correct coefficients certified by NIST to 15 digits) is also a gradient descent problem, and an instructive one: its columns run from 83 (a price index) to 554,894 (the GNP column). The program standardises the columns, so the intercept becomes the mean of $y$ and a 6 by 6 problem is left; it finds the eigenvalues of the Hessian with Jacobi rotations, takes the best step, runs until the error has fallen a million-fold, and then maps the coefficients back to the original units to score them against NIST. Then it runs the *same* problem as measured, with the safe step $1/\lambda_{\max}$. Standard library only: it runs in the page.

```python
"""Gradient descent on a real problem: the Longley data, in the units it came in and standardised.

Sixteen years of US employment figures and six predictors whose sizes run from 83 (a price index) to 554,894 (GNP in millions of dollars). NIST publishes
the correct coefficients to 15 digits, so every run can be scored. Standard library only, so it runs in the page.
"""
import math
from operator import mul

rows = """60323 83.0 234289 2356 1590 107608 1947
61122 88.5 259426 2325 1456 108632 1948
60171 88.2 258054 3682 1616 109773 1949
61187 89.5 284599 3351 1650 110929 1950
63221 96.2 328975 2099 3099 112075 1951
63639 98.1 346999 1932 3594 113270 1952
64989 99.0 365385 1870 3547 115094 1953
63761 100.0 363112 3578 3350 116219 1954
66019 101.2 397469 2904 3048 117388 1955
67857 104.6 419180 2822 2857 118734 1956
68169 108.4 442769 2936 2798 120445 1957
66513 110.8 444546 4681 2637 121950 1958
68655 112.6 482704 3813 2552 123366 1959
69564 114.2 502601 3931 2514 125368 1960
69331 115.7 518173 4806 2572 127852 1961
70551 116.9 554894 4007 2827 130081 1962"""
table = [[float(v) for v in line.split()] for line in rows.splitlines()]
y = [r[0] for r in table]
P = [r[1:] for r in table]
n, d = len(y), 6
certified = [-3482258.63459582, 15.0618722713733, -0.0358191792925910, -2.02022980381683, -1.03322686717359, -0.0511041056535807, 1829.15146461355]


def eigenvalues(A):
    """Jacobi rotations: the eigenvalues of a small symmetric matrix."""
    m = len(A)
    A = [row[:] for row in A]
    for _ in range(60):
        off = sum(A[i][j] ** 2 for i in range(m) for j in range(m) if i != j)
        if off < 1e-24:
            break
        for p in range(m - 1):
            for q in range(p + 1, m):
                if abs(A[p][q]) < 1e-300:
                    continue
                theta = (A[q][q] - A[p][p]) / (2 * A[p][q])
                t = (1 if theta >= 0 else -1) / (abs(theta) + math.sqrt(theta * theta + 1))
                c = 1 / math.sqrt(t * t + 1)
                s = t * c
                for k in range(m):
                    A[k][p], A[k][q] = c * A[k][p] - s * A[k][q], s * A[k][p] + c * A[k][q]
                for k in range(m):
                    A[p][k], A[q][k] = c * A[p][k] - s * A[q][k], s * A[p][k] + c * A[q][k]
    return sorted(A[i][i] for i in range(m))


def solve(A, b):
    """Gaussian elimination with partial pivoting: the exact answer to compare a run with."""
    m = len(b)
    M = [A[i][:] + [b[i]] for i in range(m)]
    for c in range(m):
        piv = max(range(c, m), key=lambda r: abs(M[r][c]))
        M[c], M[piv] = M[piv], M[c]
        for r in range(c + 1, m):
            f = M[r][c] / M[c][c]
            for k in range(c, m + 1):
                M[r][k] -= f * M[c][k]
    w = [0.0] * m
    for r in range(m - 1, -1, -1):
        w[r] = (M[r][m] - sum(M[r][k] * w[k] for k in range(r + 1, m))) / M[r][r]
    return w


def correct_digits(w, truth):
    worst = 16.0
    for got, want in zip(w, truth):
        err = abs(got - want) / abs(want)
        worst = min(worst, 16.0 if err == 0 else -math.log10(err))
    return max(0.0, worst)


def dot(a, b):
    return sum(map(mul, a, b))


def descend(H, c, eta, w_star, shrink, cap):
    """w <- w - eta (H w - c), starting at zero, until sqrt((w - w*)' (H/2) (w - w*)) has fallen by `shrink`. Returns (steps, w, error left).

    The gradient g = H w - c is H (w - w*), so the error is sqrt((w - w*) . g / 2): one dot product, not a second matrix product per step.
    """
    m = len(c)

    def err(w, g):
        return math.sqrt(max(dot([w[i] - w_star[i] for i in range(m)], g) / 2, 0.0))

    w = [0.0] * m
    g = [dot(H[i], w) - c[i] for i in range(m)]
    e0 = err(w, g)
    for t in range(1, cap + 1):
        w = [w[i] - eta * g[i] for i in range(m)]
        g = [dot(H[i], w) - c[i] for i in range(m)]
        if err(w, g) <= e0 / shrink:
            return t, w, err(w, g) / e0
    return cap, w, err(w, g) / e0


# 1. Standardised: subtract each column's mean, divide by its spread. The intercept then decouples (it is the mean of y), leaving a 6 by 6 problem.
mean = [sum(row[j] for row in P) / n for j in range(d)]
sd = [math.sqrt(sum((row[j] - mean[j]) ** 2 for row in P) / n) for j in range(d)]
Z = [[(row[j] - mean[j]) / sd[j] for j in range(d)] for row in P]
ybar = sum(y) / n
H = [[2 / n * sum(Z[k][i] * Z[k][j] for k in range(n)) for j in range(d)] for i in range(d)]
c = [2 / n * sum(Z[k][i] * (y[k] - ybar) for k in range(n)) for i in range(d)]
eig = eigenvalues(H)
lo, hi = eig[0], eig[-1]
kappa = hi / lo
print("standardised Longley, eigenvalues of the Hessian:", " ".join(f"{e:.4g}" for e in eig))
print(f"kappa = {kappa:.0f}, largest stable step 2/lambda_max = {2 / hi:.4f}, best step = {2 / (hi + lo):.4f}")
print(f"steps to cut the error a million-fold, formula: {math.log(1e6) / -math.log1p(-2 / (kappa + 1)):,.0f}")

w_star = solve(H, c)
steps, w, left = descend(H, c, 2 / (hi + lo), w_star, 1e6, 150000)
print(f"gradient descent: {steps:,} steps, error left {left:.1e}")


def raw_units(w_std):
    """Undo the standardising: slope_j = w_j / sd_j, intercept = ybar - sum(w_j mean_j / sd_j)."""
    slopes = [w_std[j] / sd[j] for j in range(d)]
    return [ybar - sum(slopes[j] * mean[j] for j in range(d))] + slopes


for name, coef in [("after the run", raw_units(w)), ("exact solution", raw_units(w_star))]:
    print(f"  {name:14s} correct digits against NIST: {correct_digits(coef, certified):4.1f}   intercept {coef[0]:,.1f}   year {coef[6]:.4f}")

# 2. As measured: the same problem with a column of ones and the six columns in their own units. 1/lambda_max is a step that is certainly stable.
X = [[1.0] + row for row in P]
G = [[2 / n * sum(X[k][i] * X[k][j] for k in range(n)) for j in range(d + 1)] for i in range(d + 1)]
b = [2 / n * sum(X[k][i] * y[k] for k in range(n)) for i in range(d + 1)]
v = [1.0] * (d + 1)
for _ in range(200):
    u = [sum(G[i][j] * v[j] for j in range(d + 1)) for i in range(d + 1)]
    norm = math.sqrt(sum(x * x for x in u))
    v = [x / norm for x in u]
big = norm
print()
print(f"as measured: largest curvature {big:.3g}, largest stable step 2/lambda_max = {2 / big:.2g}")
w = [0.0] * (d + 1)
for t in range(1, 50001):
    w = [w[i] - (1 / big) * (dot(G[i], w) - b[i]) for i in range(d + 1)]


def rmse(coef):
    return math.sqrt(sum((sum(X[k][j] * coef[j] for j in range(d + 1)) - y[k]) ** 2 for k in range(n)) / n)


print(f"after 50,000 steps at 1/lambda_max: intercept {w[0]:,.1f} (NIST: {certified[0]:,.1f}), year {w[6]:.4f} (NIST: {certified[6]:.4f})")
print(f"root mean square error of the fit: {rmse(w):,.1f} as measured after 50,000 steps, {rmse(raw_units(w_star)):,.1f} at the minimum")
```

**Observed output (the Run button in the page prints the same text):**

```text
standardised Longley, eigenvalues of the Hessian: 0.0007534 0.005104 0.02986 0.4069 2.351 9.207
kappa = 12220, largest stable step 2/lambda_max = 0.2172, best step = 0.2172
steps to cut the error a million-fold, formula: 84,413
gradient descent: 84,158 steps, error left 1.0e-06
  after the run  correct digits against NIST:  5.0   intercept -3,482,256.9   year 1829.1506
  exact solution correct digits against NIST: 12.0   intercept -3,482,258.6   year 1829.1515

as measured: largest curvature 3.46e+11, largest stable step 2/lambda_max = 5.8e-12
after 50,000 steps at 1/lambda_max: intercept 0.0 (NIST: -3,482,258.6), year 0.0167 (NIST: 1829.1515)
root mean square error of the fit: 910.6 as measured after 50,000 steps, 228.6 at the minimum
```

What to notice:

- **Standardised, the problem is solvable but not easy.** The eigenvalues of the Hessian run from 0.00075 to 9.2, so $\kappa = 12{,}220$. The formula says 84,413 steps for a million-fold cut and the run took 84,158. The best step and the limit coincide to four digits (0.2172) because $\kappa$ is so large.
- **Scaling cannot remove what is left.** $\kappa = 12{,}220$ is no longer about units. The smallest eigenvalue belongs to a combination of columns that the data barely determines (GNP, the deflator, the population and the year all rise together): the same fact that cost Module 00 its digits, seen from the other side. Gradient descent is slow along that direction for the same reason the normal equations were inaccurate along it. The remedy is a different loss, not a different unit: ridge regression (Module 03) adds a constant to the diagonal of $H$ and lifts the smallest eigenvalue. Stopping early is closely related, and Module 03 returns to it.
- **Five digits after the run, twelve for the exact solution.** At an error of $10^{-6}$ the coefficients agree with NIST to 5 digits (the intercept is $-3{,}482{,}256.9$ against $-3{,}482{,}258.6$). Solving the same standardised system by elimination gives 12.
- **As measured, the walk is stuck.** The largest curvature is $3.5 \times 10^{11}$, so the step must be below $5.8 \times 10^{-12}$. After 50,000 steps at the safe step the intercept is still 0.0 (NIST: $-3{,}482{,}258.6$) and the coefficient of the year is 0.0167 (NIST: 1,829.15).
- **The loss can finish before the coefficients do.** After those 50,000 steps the root mean square error of the fit is 910.6, four times the 228.6 of the minimum, so here the loss does show that something is wrong. Workflow 1 shows the opposite case: on the diabetes data with the mean removed, 200,000 steps give an RMSE of 53.48, equal to the minimum's, while the coefficient furthest from its exact value is still 3.5% off and the gradient norm is 8.3. **A loss that has stopped falling does not tell you that the coefficients have arrived.**

Put every problem of this lesson on one chart and the pattern is plain: in each, removing the mean and then dividing by the spread moves the cost down by orders of magnitude.

![Horizontal bars on a log scale of the steps needed to cut the error a million-fold at the best step size, for four problems in up to three units each. Five points: 483 as measured, 13 with the mean removed, 1 standardised. Engel households: 39 million, 1.9 million and 1. Diabetes: 360 million, 526,916 and 3,247. Longley: 1.6 times ten to the 20 as measured, 2.3 times ten to the 12 with the mean removed, and 84,413 standardised.](images/gd-steps-by-units.svg)

*Steps for a million-fold cut at the best step size, from the formula of section 2. Wherever a run was short enough to do (under 300,000 steps) it landed within 10% of the bar.*

### 3.2 Reading a Run

A training run gives you one curve, the loss against the step number. It tells you what is wrong if you know what each shape means:

| What the curve does | What it means | What to do |
| :--- | :--- | :--- |
| Rises, then `inf` or `NaN` | The step is above $2/\lambda_{\max}$ (the steep direction overshoots more than it corrects) | Scale the columns; then take a step below the limit, which a few power iterations on $X^T X$ will give you |
| Falls smoothly, but so slowly that it never finishes | The step is safe but the bowl is long: $\kappa$ is large | Remove the mean, scale; a different step size will not fix a bad $\kappa$ |
| Falls fast, then stops at a level that jitters | SGD noise floor: a constant step with small batches | Smaller step, bigger batch, or a decaying step (section 4) |
| Falls and looks finished, but the coefficients are off | The loss is almost flat along some direction, and the coefficients along it are barely determined | Check the gradient norm and the change in the weights; compare with a direct solve on a subset; regularise |

---

## 4. Streams and Mini-Batches: SGD

Full-batch gradient descent reads every row to take one step. **Stochastic gradient descent** (SGD) takes a step from a **mini-batch**, a handful of rows: the gradient it computes is noisy, but its average over all batches is the full gradient. The data can then arrive in a stream and never be held at once.

### 4.1 A Stream, a Running Standardiser and Mini-Batch SGD

The program makes a synthetic stream with a known answer: three features measured in the millions (a time counter), the tens (a count) and the tenths (a rate), and $y = 3.5 + 2.5\times 10^{-5}x_0 + 0.08x_1 + 15x_2$ plus noise of spread 0.25, so the best possible mean squared error is $0.25^2 = 0.0625$. A **Welford** standardiser keeps a running mean and variance of each feature in $O(d)$ memory, one row at a time, with none of the cancellation that the textbook "sum of squares minus square of the sum" suffers. First the stream goes in as it is, then standardised with a decaying step; at the end the weights are mapped back to the original units, which is the formula of Exercise 4. Standard library only: it runs in the page.

```python
"""A stream of rows, a running standardiser and mini-batch SGD.

Synthetic data with a known answer: three features measured in the millions, the tens and the tenths. The standardiser keeps a running mean and
variance in O(d) memory (Welford's algorithm), so nothing needs the whole data set. Standard library only, so it runs in the page.
"""
import math
import random

TRUE_W = [2.5e-5, 0.08, 15.0]  # the weights the data were made with, in the units the features come in
TRUE_B = 3.5
D = len(TRUE_W)


def make_stream(n_rows, seed):
    """Rows (x, y): x0 about 1.7 million (a time counter), x1 about 50 (a count), x2 about 0.09 (a rate); y = b + w.x + noise with spread 0.25."""
    rng = random.Random(seed)
    for _ in range(n_rows):
        x = [rng.gauss(1.68e6, 4.5e4), rng.gauss(50.0, 15.0), rng.betavariate(2.0, 20.0)]
        yield x, TRUE_B + sum(w * v for w, v in zip(TRUE_W, x)) + rng.gauss(0.0, 0.25)


class Welford:
    """Running mean and variance, one row at a time, with no catastrophic cancellation."""

    def __init__(self, d):
        self.count, self.mean, self.m2 = 0, [0.0] * d, [0.0] * d

    def add(self, x):
        self.count += 1
        for j, v in enumerate(x):
            delta = v - self.mean[j]
            self.mean[j] += delta / self.count
            self.m2[j] += delta * (v - self.mean[j])

    def std(self):
        return [math.sqrt(m / (self.count - 1)) if self.count > 1 and m > 0 else 1.0 for m in self.m2]


def sgd_step(w, b, rows, eta, scale=None):
    """One mini-batch step on the mean squared error: g = (2/m) X'(Xw + b - y). `scale` is (mean, std) to standardise with, or None to use the rows as they are."""
    m = len(rows)
    gw, gb, loss = [0.0] * D, 0.0, 0.0
    for x, y in rows:
        z = x if scale is None else [(v - mu) / s for v, mu, s in zip(x, *scale)]
        r = b + sum(wj * zj for wj, zj in zip(w, z)) - y
        loss += r * r / m
        gb += 2 * r / m
        for j in range(D):
            gw[j] += 2 * r * z[j] / m
    return [wj - eta * g for wj, g in zip(w, gw)], b - eta * gb, loss


rows = list(make_stream(20000, seed=42))
batches = [rows[i:i + 256] for i in range(0, len(rows) - 255, 256)]

# 1. The features as they come, step size 0.01: the millions column makes a gradient so large that the weights overflow in a few steps.
print("as measured, step size 0.01")
w, b = [0.0] * D, 0.0
for t, batch in enumerate(batches[:40], 1):
    w, b, loss = sgd_step(w, b, batch, 0.01)
    if t <= 4 or not math.isfinite(loss):
        print(f"  batch {t}: loss {loss:.3g}")
    if not math.isfinite(loss):
        print("  the loss is no longer a number: the run has diverged")
        break

# 2. Standardised with running statistics, step size decaying as 1 / (1 + 0.01 t), three passes over the stream.
print()
print("standardised with a running mean and spread")
scaler = Welford(D)
w, b, t = [0.0] * D, 0.0, 0
for epoch in range(3):
    for batch in batches:
        for x, _ in batch:
            scaler.add(x)
        eta = 0.08 / (1 + 0.01 * t)
        w, b, loss = sgd_step(w, b, batch, eta, (scaler.mean, scaler.std()))
        t += 1
    print(f"  pass {epoch + 1}: last batch loss {loss:.4f} (the noise alone gives {0.25 ** 2:.4f}), step size {eta:.4f}")

# 3. Back to the original units: y = b + sum w_j (x_j - mu_j) / s_j, so the slope is w_j / s_j and the intercept b - sum w_j mu_j / s_j.
std = scaler.std()
slope = [wj / s for wj, s in zip(w, std)]
intercept = b - sum(wj * mu / s for wj, mu, s in zip(w, scaler.mean, std))
print()
print("weight      truth        learned     relative error")
for j in range(D):
    print(f"w[{j}]    {TRUE_W[j]:10.4g}  {slope[j]:12.4g}  {abs(slope[j] - TRUE_W[j]) / TRUE_W[j]:10.2%}")
print(f"bias    {TRUE_B:10.4g}  {intercept:12.4g}  {abs(intercept - TRUE_B) / TRUE_B:10.2%}")
```

**Observed output (the Run button in the page prints the same text):**

```text
as measured, step size 0.01
  batch 1: loss 2.58e+03
  batch 2: loss 8.14e+24
  batch 3: loss 2.58e+46
  batch 4: loss 8.19e+67
  batch 16: loss inf
  the loss is no longer a number: the run has diverged

standardised with a running mean and spread
  pass 1: last batch loss 0.0642 (the noise alone gives 0.0625), step size 0.0452
  pass 2: last batch loss 0.0642 (the noise alone gives 0.0625), step size 0.0314
  pass 3: last batch loss 0.0643 (the noise alone gives 0.0625), step size 0.0240

weight      truth        learned     relative error
w[0]       2.5e-05     2.505e-05       0.19%
w[1]          0.08        0.0799       0.13%
w[2]            15         15.01       0.04%
bias           3.5         3.432       1.94%
```

What to notice:

- **As measured, the loss explodes** by a factor of $10^{21}$ per batch (2,580, then $8 \times 10^{24}$, then $3 \times 10^{46}$) and is `inf` at the 16th batch. The time-counter column makes the largest curvature about $5.6 \times 10^{12}$, so the stable step is below $4 \times 10^{-13}$, and 0.01 is some thirty billion times too large.
- **Standardised, it lands on the noise.** The loss of the last batch is 0.0642, against 0.0625 for the noise alone: there is nothing left to learn. The weights come back within 0.2% for the three features.
- **The bias is 1.9% off, and it should be.** In original units the intercept is the mean of $y$ (about 50.9) minus $\sum_j (w_j/s_j)\,\mu_j$ (the three terms are 42.0, 4.0 and 1.4), so a 0.19% error in the first slope alone moves it by $0.0019 \times 42 = 0.08$, which is 2% of 3.5. Centring moves the error of the slopes into the intercept, multiplied by the mean.
- **The scaler moved while the model learned.** The running mean and spread change as rows arrive, so the early weights were fitted in slightly different coordinates from the final ones. For a stationary stream that washes out. In production, fit the scaler on a warm-up sample, **freeze it, and ship its mean and spread with the model**.

### 4.2 The Noise Floor

A constant step with a mini-batch never settles: the gradient it follows is the true one plus noise, and the noise does not vanish at the minimum. The picture shows the standardised diabetes data with the same step size, 0.02, four ways:

![Four curves of the error above the minimum against the number of examples seen, on log scales. One example per step with a constant step falls fast and then stops at a noise floor near 900. Thirty-two examples per step falls later but reaches about 30. One example per step with a step shrinking as one over one plus 0.01 t keeps falling to about 15. Full-batch gradient descent is the slowest at first because each of its steps reads all 442 rows, and reaches about 21.](images/sgd-noise-floor.svg)

*Median of ten runs for each curve. Full-batch descent at the same step is counted in examples, not steps.*

Workflow 3 measures the floor: it is **proportional to the step size** (about 32,000 per unit of step for steps of 0.005 and 0.01, a little more at 0.02, twice that at 0.04) and **inversely proportional to the batch size** (the floor times the batch is 733, 756 and 850 for batches of 1, 4 and 16). At a batch of 64 the number stops following the rule, because 20,000 examples are only 312 steps and the run has not yet finished descending the flat direction: two different errors, the noise and the unfinished walk, share one curve. Shrinking the step as $\eta_t = \eta_0/(1 + \alpha t)$ satisfies the Robbins-Monro conditions of section 2 and removes the noise floor: that run is the lowest at the end of the picture. A smaller step trades the floor for a longer walk, which is why a decaying schedule is the usual answer.

---

## 5. When Gradient Descent Is the Right Tool

The usual reason given for gradient descent on a linear model is that "the normal equation cannot handle big data". **That is half right.** The normal equations do *not* need the rows in memory: $X^T X$ is a sum over rows, so it can be accumulated chunk by chunk with memory $O(d^2)$ whatever $n$ is, and then solved once. What the normal equations cannot escape is $d$: forming $X^T X$ costs $O(nd^2)$, holding it costs $O(d^2)$ memory and solving it $O(d^3)$.

Workflow 4 streams a million rows through both methods. Both read each chunk once and neither ever holds more than a chunk. With 20 features the two take the same time and reach the same accuracy to three decimals; at 100 features the exact method is 1.7 times slower; at 400 it is about 9 times slower, for an error that is 0.0020 above the noise instead of 0.0119. The formulas say what happens at web scale, with $n = 10^8$ rows:

| Features $d$ | $X^T X$ in memory | flops to form it, $nd^2$ | flops to solve, $d^3/3$ | flops of one SGD pass, about $4nd$ |
| ---: | ---: | ---: | ---: | ---: |
| 20 | 0.0003 GB | $4.0 \times 10^{10}$ | $2.7 \times 10^{3}$ | $8.0 \times 10^{9}$ |
| 400 | 1.3 MB | $1.6 \times 10^{13}$ | $2.1 \times 10^{7}$ | $1.6 \times 10^{11}$ |
| 5,000 | 0.2 GB | $2.5 \times 10^{15}$ | $4.2 \times 10^{10}$ | $2.0 \times 10^{12}$ |
| 50,000 | 20 GB | $2.5 \times 10^{17}$ | $4.2 \times 10^{13}$ | $2.0 \times 10^{13}$ |

A working rule that follows from it:

- **Up to a few thousand features, use the normal equations** (or QR, Module 00), streamed in chunks if $n$ is large: exact, nothing to tune, and fast.
- **Use gradient descent when $d$ is large** (tens of thousands, or sparse features where $X^T X$ would be dense), **when the model has no formula** (logistic regression, neural networks), or **when data arrives continuously and the model must follow it**.
- Either way, **standardise first**, and log $\kappa$ or the step size with the model.

---

## 6. Practical Hands-On Verification Workflows (Python 3.13, NumPy 2.5.5, scikit-learn 1.10)

### Workflow 1: Units on the Diabetes Data (442 patients)

```python
import numpy as np
from sklearn.datasets import load_diabetes

data = load_diabetes(scaled=False)                    # 442 patients, ten measurements in their own units (age in years, blood sugar in mg/dl, ...)
X0, y = data.data, data.target
n = len(y)
mean, sd = X0.mean(axis=0), X0.std(axis=0)
ones = np.ones((n, 1))
views = {
    "as measured": np.hstack([ones, X0]),
    "mean removed": np.hstack([ones, X0 - mean]),
    "standardised": np.hstack([ones, (X0 - mean) / sd]),
}


def descend(X, steps, shrink=1e6):
    """Gradient descent from zero weights at the best step size; stops when the error has fallen by `shrink` or after `steps` steps."""
    H, c = 2 * X.T @ X / n, 2 * X.T @ y / n           # the Hessian and the constant part of the gradient
    lo, hi = np.linalg.eigvalsh(H)[[0, -1]]
    eta = 2 / (hi + lo)
    w_star = np.linalg.lstsq(X, y, rcond=None)[0]
    A = H / 2
    err = lambda w: float(np.sqrt((w - w_star) @ A @ (w - w_star)))
    w, e0, t = np.zeros(X.shape[1]), err(np.zeros(X.shape[1])), 0
    while t < steps and err(w) > e0 / shrink:
        w, t = w - eta * (H @ w - c), t + 1
    rmse = float(np.sqrt(np.mean((X @ w - y) ** 2)))
    worst = float(np.max(np.abs(w - w_star) / np.abs(w_star)))   # the coefficient that is furthest from its exact value, as a fraction of it
    return hi / lo, 2 / hi, eta, t, err(w) / e0, rmse, np.sqrt(np.mean((X @ w_star - y) ** 2)), worst, float(np.linalg.norm(H @ w - c))


print(f"{'units of x':13s} {'kappa':>9s} {'2/lam_max':>10s} {'steps formula':>14s} {'steps run':>10s} {'error left':>11s} {'RMSE':>7s} {'worst coef':>11s} {'|gradient|':>11s}")
for name, X in views.items():
    kappa, limit, eta, steps, left, rmse, best, worst, gnorm = descend(X, 200_000)
    formula = np.log(1e6) / -np.log1p(-2 / (kappa + 1))
    print(f"{name:13s} {kappa:9.3g} {limit:10.3g} {formula:14,.0f} {steps:10,d} {left:11.2g} {rmse:7.2f} {worst:11.1%} {gnorm:11.3g}")
print(f"RMSE at the exact least-squares solution: {best:.2f}")

# the standardised run, mapped back to the units the measurements came in, against the exact answer
X = views["standardised"]
H, c = 2 * X.T @ X / n, 2 * X.T @ y / n
lo, hi = np.linalg.eigvalsh(H)[[0, -1]]
w = np.zeros(11)
for _ in range(3000):
    w = w - 2 / (hi + lo) * (H @ w - c)
slope = w[1:] / sd
intercept = w[0] - np.sum(w[1:] * mean / sd)
exact = np.linalg.lstsq(views["as measured"], y, rcond=None)[0]
print()
print("coefficient    gradient descent (3,000 steps)   exact")
for name, got, want in zip(["intercept"] + list(data.feature_names), np.r_[intercept, slope], exact):
    print(f"{name:12s} {got:14.4f} {want:22.4f}")
```

**Observed Output:**

```text
units of x        kappa  2/lam_max  steps formula  steps run  error left    RMSE  worst coef  |gradient|
as measured    5.24e+07   1.36e-05    361,726,935    200,000        0.94  162.00      952.4%    8.27e+04
mean removed   7.63e+04   0.000487        526,916    200,000     0.00067   53.48        3.5%        8.28
standardised        470      0.248          3,247      2,936       1e-06   53.48        0.0%    0.000645
RMSE at the exact least-squares solution: 53.48

coefficient    gradient descent (3,000 steps)   exact
intercept         -334.5660              -334.5671
age                 -0.0364                -0.0364
sex                -22.8597               -22.8596
bmi                  5.6030                 5.6030
bp                   1.1168                 1.1168
s1                  -1.0900                -1.0900
s2                   0.7464                 0.7465
s3                   0.3720                 0.3720
s4                   6.5338                 6.5338
s5                  68.4830                68.4831
s6                   0.2801                 0.2801
```

What to notice:

- **Two removals of units, two large factors.** Removing the mean takes $\kappa$ from $5.2 \times 10^7$ to $7.6 \times 10^4$ (a factor of about 690); dividing by the spread takes it to 470 (another factor of 160). The formula's steps go from 360 million to 527,000 to 3,247.
- **The runs follow.** Standardised: 2,936 steps to a million-fold cut (the formula's 3,247 is a worst case over starting points, and a run from zero weights can be a little under it), every coefficient exact to the printed digits and a gradient norm of 0.0006. Mean removed: 200,000 steps leave $6.7\times 10^{-4}$ of the error and an RMSE of 53.48, the same as the minimum's, **but the worst coefficient is still 3.5% off and the gradient norm is 8.3**: the fit has finished and the coefficients have not (section 3.1). As measured: 200,000 steps leave 0.94 of the error, the fit has an RMSE of 162 (worse than predicting the mean of the targets, which gives about 77) and one coefficient is off by more than nine times its value.
- **Mapped back to the original units, 3,000 standardised steps give the exact coefficients** to four decimals, as the second table shows: `bmi` 5.6030, `s5` 68.4830, `sex` $-22.86$.

The standardised diabetes problem is also the cleanest place to see the step-size rule. Sweep the step from 2% of the limit $2/\lambda_{\max}$ up to the limit and count the steps to a million-fold cut:

![Steps to cut the error a million-fold against the step size as a fraction of the limit 2 over the largest curvature, on the standardised diabetes data with condition number 470, on a log scale. A falling curve starts near 150,000 steps at 2% of the limit and reaches about 3,000 near 100%. Black dots from real runs lie on or a little under the curve. A star at the best step marks 2,936 steps. Beyond the limit the error grows and the runs, drawn as crosses, never finish.](images/gd-step-size-cliff.svg)

*Too small is slow, too large is a cliff. Because $\kappa$ is 470 the best step is within a fraction of a per cent of the limit, so the cheapest place to stand is right beside the edge. The dots are runs; the curve is the formula.*

### Workflow 2: The Same Thing in scikit-learn

```python
import warnings

import numpy as np
from sklearn.datasets import load_diabetes
from sklearn.linear_model import LinearRegression, SGDRegressor
from sklearn.metrics import mean_squared_error
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

data = load_diabetes(scaled=False)                    # the measurements in their own units
X_train, X_test, y_train, y_test = train_test_split(data.data, data.target, test_size=0.25, random_state=0)
rmse = lambda model, X, y: float(np.sqrt(mean_squared_error(y, model.predict(X))))


def report(name, model):
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        model.fit(X_train, y_train)
    test = rmse(model, X_test, y_test)
    note = "; ".join(sorted({w.category.__name__ for w in caught}))
    print(f"{name:46s} test RMSE {test:12.2f}   {note}")


report("LinearRegression (exact)", LinearRegression())
report("SGDRegressor on the raw columns", SGDRegressor(random_state=0))
report("SGDRegressor on the raw columns, eta0 = 1e-7", SGDRegressor(eta0=1e-7, random_state=0))
report("StandardScaler + SGDRegressor", make_pipeline(StandardScaler(), SGDRegressor(random_state=0)))
report("StandardScaler + SGDRegressor, constant 0.01", make_pipeline(StandardScaler(), SGDRegressor(learning_rate="constant", eta0=0.01, random_state=0)))

# the same pipeline with the scaler fitted on all the rows before the split: the leak. How much does it change the answer?
leaky = StandardScaler().fit(data.data)
X_tr_leak, X_te_leak = leaky.transform(X_train), leaky.transform(X_test)
clean = make_pipeline(StandardScaler(), SGDRegressor(random_state=0)).fit(X_train, y_train)
leak = SGDRegressor(random_state=0).fit(X_tr_leak, y_train)
print()
print(f"scaler fitted on the training rows only: test RMSE {rmse(clean, X_test, y_test):.3f}")
print(f"scaler fitted on all rows (the leak):    test RMSE {float(np.sqrt(mean_squared_error(y_test, leak.predict(X_te_leak)))):.3f}")

# a stream: rows arrive in chunks of 40, the scaler and the model are both updated chunk by chunk
scaler, model = StandardScaler(), SGDRegressor(random_state=0)
order = np.random.default_rng(0).permutation(len(y_train))
for epoch in range(60):
    for start in range(0, len(order), 40):
        idx = order[start:start + 40]
        scaler.partial_fit(X_train[idx])
        model.partial_fit(scaler.transform(X_train[idx]), y_train[idx])
stream_rmse = float(np.sqrt(mean_squared_error(y_test, model.predict(scaler.transform(X_test)))))
print(f"streamed in chunks of 40, 60 passes: test RMSE {stream_rmse:.2f}")
```

**Observed Output:**

```text
LinearRegression (exact)                       test RMSE        56.39   
SGDRegressor on the raw columns                test RMSE 23972701002025.15   
SGDRegressor on the raw columns, eta0 = 1e-7   test RMSE        61.99   ConvergenceWarning
StandardScaler + SGDRegressor                  test RMSE        56.77   
StandardScaler + SGDRegressor, constant 0.01   test RMSE        57.67   

scaler fitted on the training rows only: test RMSE 56.769
scaler fitted on all rows (the leak):    test RMSE 56.770
streamed in chunks of 40, 60 passes: test RMSE 56.73
```

What to notice:

- **The raw columns break the default `SGDRegressor` silently.** Test RMSE $2.4 \times 10^{13}$ and no warning (the last column is empty: no `ConvergenceWarning` was raised). A smaller `eta0` of $10^{-7}$ stays finite, ends at 61.99 and warns that it did not converge. With a `StandardScaler` in front, the defaults reach 56.77 against 56.39 for the exact fit.
- **Fitting the scaler on all the rows barely changes the number here** (56.769 against 56.770). The leak is real but tiny for a mean and a spread on 442 rows; its cost is that the pipeline is no longer reproducible at serving time (section 8).
- **A stream works the same way.** `StandardScaler.partial_fit` is the running standardiser of section 4.1; with the model's `partial_fit` on chunks of 40 rows and 60 passes the test RMSE is 56.73.

### Workflow 3: The Noise Floor, Measured

```python
import numpy as np
from sklearn.datasets import load_diabetes

data = load_diabetes(scaled=False)
X0, y = data.data, data.target
n = len(y)
X = np.hstack([np.ones((n, 1)), (X0 - X0.mean(axis=0)) / X0.std(axis=0)])     # standardised, with a column of ones
H, c = 2 * X.T @ X / n, 2 * X.T @ y / n
w_star = np.linalg.lstsq(X, y, rcond=None)[0]
A = H / 2
lo, hi = np.linalg.eigvalsh(H)[[0, -1]]
excess = lambda w: float((w - w_star) @ A @ (w - w_star))                      # J(w) minus its minimum, on all the rows


def sgd(batch, eta0, decay, samples, seed, window=0):
    """Mini-batch SGD from zero weights. Returns the error above the minimum after `samples` examples, or its mean over the last `window` examples' worth of steps."""
    rng, w, seen, step, tail = np.random.default_rng(seed), np.zeros(X.shape[1]), 0, 0, []
    while seen < samples:
        idx = rng.integers(0, n, size=batch)
        w = w - eta0 / (1 + decay * step) * (2 * X[idx].T @ (X[idx] @ w - y[idx]) / batch)
        step, seen = step + 1, seen + batch
        if window and seen > samples - window and step % max(1, 250 // batch) == 0:
            tail.append(excess(w))
    return float(np.mean(tail)) if window else excess(w)


print(f"curvature: lambda_max {hi:.2f}, lambda_min {lo:.4f}, so a constant step must stay below {2 / hi:.3f}")

print("\nnoise floor against step size (one example per step, 20,000 examples, median of 5 runs):")
for eta in (0.005, 0.01, 0.02, 0.04):
    floor = np.median([sgd(1, eta, 0, 20000, s, window=5000) for s in range(5)])
    print(f"  step {eta:5.3f}: error above the minimum {floor:8.1f}   per unit of step size {floor / eta:9.0f}")

print("\nnoise floor against batch size (step 0.02, 20,000 examples, median of 5 runs):")
for batch in (1, 4, 16, 64):
    floor = np.median([sgd(batch, 0.02, 0, 20000, s, window=5000) for s in range(5)])
    print(f"  batch {batch:3d}: error above the minimum {floor:8.1f}   times the batch size {floor * batch:9.0f}")

print("\nthe three runs of the picture after 60,000 examples (median of 10 runs), and full-batch descent at the same step:")
for label, batch, decay in [("one example per step, constant step", 1, 0.0), ("32 examples per step, constant step", 32, 0.0), ("one example per step, step 0.02 / (1 + 0.01 t)", 1, 0.01)]:
    final = np.median([sgd(batch, 0.02, decay, 60000, s) for s in range(10)])
    print(f"  {label:48s} {final:8.1f}")
w = np.zeros(X.shape[1])
for _ in range(60000 // n):
    w = w - 0.02 * (H @ w - c)
print(f"  {'full batch, 135 steps (each reads all 442 rows)':48s} {excess(w):8.1f}")
```

**Observed Output (about a minute):**

```text
curvature: lambda_max 8.05, lambda_min 0.0171, so a constant step must stay below 0.248

noise floor against step size (one example per step, 20,000 examples, median of 5 runs):
  step 0.005: error above the minimum    160.4   per unit of step size     32081
  step 0.010: error above the minimum    314.7   per unit of step size     31467
  step 0.020: error above the minimum    732.6   per unit of step size     36629
  step 0.040: error above the minimum   2624.8   per unit of step size     65620

noise floor against batch size (step 0.02, 20,000 examples, median of 5 runs):
  batch   1: error above the minimum    732.6   times the batch size       733
  batch   4: error above the minimum    188.9   times the batch size       756
  batch  16: error above the minimum     53.1   times the batch size       850
  batch  64: error above the minimum     28.0   times the batch size      1794

the three runs of the picture after 60,000 examples (median of 10 runs), and full-batch descent at the same step:
  one example per step, constant step                 863.4
  32 examples per step, constant step                  31.7
  one example per step, step 0.02 / (1 + 0.01 t)       15.4
  full batch, 135 steps (each reads all 442 rows)      21.3
```

What to notice:

- **The floor follows the step size** (32,081 and 31,467 per unit of step at 0.005 and 0.01; 36,629 at 0.02; 65,620 at 0.04, where $\eta\lambda_{\max}$ is 0.32, no longer small, and the approximation fails) **and the batch size** (733, 756, 850 for batches of 1, 4, 16). The picture of section 4.2 is the last block.
- **Full batch is not a winner in examples.** It uses 135 steps of 442 rows each and ends at 21.3; one example per step with a decaying step ends at 15.4 on the same 60,000 examples.

### Workflow 4: A Stream of a Million Rows, Two Ways

```python
import time

import numpy as np

CHUNK, CHUNKS = 100_000, 10                           # one million rows, produced one chunk at a time and never held all at once
NOISE = 1.0


def problem(d):
    rng = np.random.default_rng(0)
    scale = 10 ** rng.uniform(-1, 4, size=d)          # features measured in units from 0.1 to 10,000
    centre = rng.normal(size=d) * scale * 5
    return rng.normal(size=d), 3.0, scale, centre


def chunk(i, d, truth):
    w, b, scale, centre = truth
    r = np.random.default_rng(1000 + i)
    X = centre + scale * r.normal(size=(CHUNK, d))
    return X, b + ((X - centre) / scale) @ w + NOISE * r.normal(size=CHUNK)


def run(d):
    truth = problem(d)
    X_test, y_test = chunk(999, d, truth)
    first_X, _ = chunk(0, d, truth)
    mean, sd = first_X.mean(axis=0), first_X.std(axis=0)         # a warm-up scaler from the first chunk, frozen afterwards
    prep = lambda X: np.hstack([np.ones((len(X), 1)), (X - mean) / sd])

    # one pass of the normal equations: add up X'X and X'y chunk by chunk; memory is d x d, whatever the number of rows
    G, c, t_gram = np.zeros((d + 1, d + 1)), np.zeros(d + 1), 0.0
    for i in range(CHUNKS):
        X, y = chunk(i, d, truth)
        t0 = time.perf_counter()
        Z = prep(X)
        G += Z.T @ Z
        c += Z.T @ y
        t_gram += time.perf_counter() - t0
    t0 = time.perf_counter()
    w_gram = np.linalg.solve(G, c)
    t_gram += time.perf_counter() - t0

    # one pass of mini-batch SGD on the same chunks: memory is d, work per row is d
    w, t_sgd, step = np.zeros(d + 1), 0.0, 0
    for i in range(CHUNKS):
        X, y = chunk(i, d, truth)
        t0 = time.perf_counter()
        Z = prep(X)
        for s in range(0, CHUNK, 256):
            Zb, yb = Z[s:s + 256], y[s:s + 256]
            w -= 0.1 / (1 + 0.002 * step) * (2 * Zb.T @ (Zb @ w - yb) / len(yb))
            step += 1
        t_sgd += time.perf_counter() - t0

    rmse = lambda w_: float(np.sqrt(np.mean((prep(X_test) @ w_ - y_test) ** 2)))
    print(f"d = {d:3d}: normal equations {t_gram:6.2f} s, test RMSE {rmse(w_gram):.4f} | one SGD pass {t_sgd:6.2f} s, test RMSE {rmse(w):.4f} | noise alone {NOISE:.4f}")


for d in (20, 100, 400):
    run(d)

print("\nwhat the formulas say at n = 100,000,000 rows (bytes of X'X, flops to form it, flops to solve, flops of one SGD pass):")
n = 1e8
for d in (20, 400, 5_000, 50_000):
    print(f"  d = {d:6,d}: X'X {(d + 1) ** 2 * 8 / 1e9:8.3f} GB   form {n * d * d:9.2e}   solve {d ** 3 / 3:9.2e}   SGD pass {4 * n * d:9.2e}")
```

**Observed Output (one laptop, Windows; about two minutes; the times are machine-dependent, the ordering is not):**

```text
d =  20: normal equations   0.45 s, test RMSE 0.9998 | one SGD pass   0.44 s, test RMSE 1.0003 | noise alone 1.0000
d = 100: normal equations   2.52 s, test RMSE 1.0004 | one SGD pass   1.50 s, test RMSE 1.0039 | noise alone 1.0000
d = 400: normal equations  51.78 s, test RMSE 1.0020 | one SGD pass   5.50 s, test RMSE 1.0119 | noise alone 1.0000

what the formulas say at n = 100,000,000 rows (bytes of X'X, flops to form it, flops to solve, flops of one SGD pass):
  d =     20: X'X    0.000 GB   form  4.00e+10   solve  2.67e+03   SGD pass  8.00e+09
  d =    400: X'X    0.001 GB   form  1.60e+13   solve  2.13e+07   SGD pass  1.60e+11
  d =  5,000: X'X    0.200 GB   form  2.50e+15   solve  4.17e+10   SGD pass  2.00e+12
  d = 50,000: X'X   20.001 GB   form  2.50e+17   solve  4.17e+13   SGD pass  2.00e+13
```

What to notice:

- **Both methods stream.** The normal equations accumulate $X^T X$ over ten chunks of 100,000 rows; SGD takes 390 mini-batch steps per chunk. Neither holds more than one chunk.
- **The ordering is $d$, not $n$.** Equal at $d = 20$ (0.45 s against 0.44 s), 1.7 times slower at 100, 9.4 times slower at 400 (51.8 s against 5.5 s). The exact method has the better accuracy (0.0020 above the noise against 0.0119 at $d = 400$): a trade of time for the last digits, which SGD can buy back with more passes or a smaller step.

---

## 7. Hands-On Exercises and Independent Challenge

### Practical Exercises

1. **By hand.** Take the points $(1, 3), (2, 5), (3, 7), (4, 10)$ of Module 00. Remove the mean of $x$. Give the Hessian, its eigenvalues, $\kappa$, the best step and the largest stable step, then the first two steps of gradient descent from zero.
2. **The limit.** A design matrix $X \in \mathbb{R}^{10{,}000 \times 100}$ has largest singular value $\sigma_{\max} = 500$. What is $L$, the largest stable step, and what happens at $\eta = 0.05$?
3. **How many steps?** Two models are trained with the best step. Model A has $\kappa = 2$ and model B has $\kappa = 1{,}000$. How many steps does each need to shrink the error 1,000-fold?
4. **Back to the original units.** Standardised income (mean 982.47, spread 518.12) gives gradient descent an intercept of 624.15 and a slope of 251.38 (francs of food per spread of income). What are the intercept and slope in francs of income? Check them against Module 00.
5. **Read the curves.** Below is $J - J_{\min}$ after steps 0 to 7 for three runs on the five points (mean removed), with step sizes 0.1, 0.3333 and 0.55. Which is which, and what is the factor per step in each?

   | step | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
   | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
   | run A | 17.62 | 10.82 | 6.764 | 4.27 | 2.712 | 1.728 | 1.103 | 0.705 |
   | run B | 17.62 | 1.958 | 0.2177 | 0.02419 | 0.002689 | 0.0002988 | 0.00003321 | 0.000003691 |
   | run C | 17.62 | 2.493 | 3.361 | 4.837 | 6.966 | 10.03 | 14.44 | 20.8 |

<details><summary>Answers</summary>

1. With $\bar{x} = 2.5$ the mean-removed $x$ is $-1.5, -0.5, 0.5, 1.5$, so $S_{xx}/n = 5/4$ and $H = 2\,\mathrm{diag}(1, 1.25) = \mathrm{diag}(2, 2.5)$. The eigenvalues are **2 and 2.5, $\kappa = 1.25$**, the largest stable step is $2/2.5 = $ **0.8** and the best step is $2/4.5 = $ **0.4444**, with $\rho^* = 0.25/2.25 = 1/9$. From zero, $\bar{y} = 6.25$: step 1 gives $(b, w) = (5.5556, 2.5556)$ and step 2 gives $(6.1728, 2.2716)$. The minimum is $(6.25, 2.3)$, which is slope 2.3 and, in raw units, intercept $6.25 - 2.3 \times 2.5 = 0.5$, the answer of Module 00. The error is divided by 9 per step.
2. $L = \frac{2}{n}\sigma_{\max}^2 = \frac{2}{10{,}000} \times 250{,}000 = $ **50**, so the step must be below $2/50 = $ **0.04**. At $\eta = 0.05$ the factor along the steepest direction is $1 - 0.05 \times 50 = -1.5$, and $(-1.5)^{100} \approx 4.1 \times 10^{17}$: the run overflows within a few hundred steps.
3. $\rho^* = (\kappa - 1)/(\kappa + 1)$ and $t \ge \ln(10^{-3})/\ln\rho^*$. **Model A:** $\rho^* = 1/3$, $t \ge 6.91/1.10 = 6.29$, so **7 steps**. **Model B:** $\rho^* = 999/1001 = 0.998002$, $\ln\rho^* = -0.0020000$, $t \ge 3{,}453.9$, so **3,454 steps**: 493 times as many, for the same accuracy.
4. $w_{\text{raw}} = w_{\text{std}}/\sigma$ and $b_{\text{raw}} = b_{\text{std}} - w_{\text{std}}\mu/\sigma$ (derivation: $\hat{y} = w(x - \mu)/\sigma + b$). The slope is $251.38/518.12 = $ **0.4852** and the intercept $624.15 - 251.38 \times 982.47/518.12 = 624.15 - 476.67 = $ **147.48**: the line of Module 00, $147.48 + 0.4852x$.
5. **Run B is the best step** (0.3333): the error falls by a factor of 9 per step, the square of $\rho^* = 1/3$, because $J - J_{\min}$ is the *square* of the error. **Run A is a step that is too small** (0.1): the factor per step is $0.8^2 = 0.64$ (the intercept's $1 - 0.1 \times 2 = 0.8$ is the slowest), smooth and slow. **Run C has a step above the limit** (0.55 > 0.5): the factor along the steep direction is $1 - 0.55 \times 4 = -1.2$, so $J - J_{\min}$ is multiplied by $1.44$ every step and the run diverges, even though the first step looks like progress (17.6 to 2.5).

</details>

### Independent Challenge

Without scaling, can a smarter optimiser save you? Module 02.05 introduced **momentum** (the heavy-ball method of Polyak, 1964): $w_{t+1} = w_t - \alpha\nabla J(w_t) + \beta\,(w_t - w_{t-1})$. For a quadratic with curvatures between $\mu$ and $L$ the best settings are $\alpha = 4/(\sqrt{L} + \sqrt{\mu})^2$ and $\beta = \left(\frac{\sqrt{\kappa} - 1}{\sqrt{\kappa} + 1}\right)^2$, and the error then falls by about $(\sqrt{\kappa} - 1)/(\sqrt{\kappa} + 1)$ per step: the number of steps is proportional to $\sqrt{\kappa}$ instead of $\kappa$. On the Engel households, as measured and with the mean removed, (1) how many steps does plain gradient descent need for a million-fold cut, and how many does the formula for the heavy ball give? (2) Run it and report the steps it takes. (3) How does that compare with standardising the data?

<details><summary>Answer</summary>

```python
import math

engel = {"mx": 982.4730439931191, "mxx": 1233706.7504169897, "my": 624.1501113133555, "mxy": 743458.4903238474}


def view(a, kind):
    var = a["mxx"] - a["mx"] ** 2
    c = 0.0 if kind == "as measured" else a["mx"]
    mean = a["mx"] - c
    return {"mean": mean, "spread": var, "mxx": var + mean**2, "my": a["my"], "mxy": a["mxy"] - c * a["my"]}


def curvature(v):
    hi = (1 + v["mxx"]) + math.hypot(1 - v["mxx"], 2 * v["mean"])
    return 4 * v["spread"] / hi, hi


def grad(v, t):
    b, w = t
    return 2 * (b + w * v["mean"] - v["my"]), 2 * (b * v["mean"] + w * v["mxx"] - v["mxy"])


def error(v, at, t):
    db, dw = t[0] - at[0], t[1] - at[1]
    return math.sqrt(max(db * db + 2 * v["mean"] * db * dw + v["mxx"] * dw * dw, 0.0))


for kind in ("as measured", "mean removed"):
    v = view(engel, "as measured" if kind == "as measured" else "centred")
    lo, hi = curvature(v)
    kappa = hi / lo
    w_star = (v["my"] - (v["mxy"] - v["mean"] * v["my"]) / v["spread"] * v["mean"], (v["mxy"] - v["mean"] * v["my"]) / v["spread"])
    e0 = error(v, w_star, (0.0, 0.0))
    alpha = 4 / (math.sqrt(hi) + math.sqrt(lo)) ** 2
    beta = ((math.sqrt(kappa) - 1) / (math.sqrt(kappa) + 1)) ** 2
    prev = cur = (0.0, 0.0)
    reached = None
    for t in range(1, 200001):
        g = grad(v, cur)
        nxt = (cur[0] - alpha * g[0] + beta * (cur[0] - prev[0]), cur[1] - alpha * g[1] + beta * (cur[1] - prev[1]))
        prev, cur = cur, nxt
        if error(v, w_star, cur) <= e0 / 1e6:
            reached = t
            break
    plain = math.log(1e6) / -math.log1p(-2 / (kappa + 1))
    ball = math.log(1e6) / -math.log((math.sqrt(kappa) - 1) / (math.sqrt(kappa) + 1))
    print(f"{kind:13s} kappa {kappa:9.3g}: plain descent needs {plain:12,.0f} steps; heavy ball (formula {ball:8,.0f}) took {reached:,}")
```

```text
as measured   kappa  5.67e+06: plain descent needs   39,164,479 steps; heavy ball (formula   16,448) took 29,521
mean removed  kappa  2.68e+05: plain descent needs    1,854,411 steps; heavy ball (formula    3,579) took 5,746
```

1. Plain descent needs $3.9 \times 10^7$ steps as measured and $1.85 \times 10^6$ with the mean removed (section 1.4). The heavy-ball formula gives 16,448 and 3,579.
2. The runs take **29,521** and **5,746** steps: more than the asymptotic formula (the formula is the rate once the error has settled into its slowest mode), and still **1,300 times** and **320 times** fewer than plain descent. Momentum is a very good answer to a bad $\kappa$.
3. Standardising needs **one step**, costs one pass over the data, and makes every optimiser's life easier. Momentum changes the walk; scaling changes the *problem*. Use both when the problem is not a line, but scale first.

</details>

---

## 8. Common Mistakes and Troubleshooting

### Anti-Pattern 1: Fitting the Scaler on Data You Will Not Have at Serving Time

```python
import numpy as np
from sklearn.linear_model import SGDRegressor
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

# WRONG: the scaler sees the test rows, and a scaler refitted on each request batch gives different coordinates every time
scaler = StandardScaler().fit(np.vstack([X_train, X_test]))
model = SGDRegressor().fit(scaler.transform(X_train), y_train)
prediction = model.predict(StandardScaler().fit_transform(X_request))   # a single row becomes all zeros

# RIGHT: one pipeline, fitted on the training rows, saved as one object; serving only calls transform
pipeline = make_pipeline(StandardScaler(), SGDRegressor(random_state=0)).fit(X_train, y_train)
prediction = pipeline.predict(X_request)
```

Workflow 2 measured the leak at 0.001 RMSE on the diabetes data: scaling statistics carry little information about the test rows. The serving bug is not small: a scaler refitted on one row sees a spread of 0 (a division by zero or a row of zeros) and on a batch it sees that batch's mean, so the same patient gets a different prediction depending on who else is in the request. **The mean and spread are model parameters.** Save them with the weights.

### Anti-Pattern 2: Omitting the $1/m$ Batch Normalizer in Gradients

A classic bug is to write the mini-batch gradient as

$$\text{wrong:}\quad g = X_{\text{batch}}^T (X_{\text{batch}} w - y_{\text{batch}}) \qquad\qquad \text{right:}\quad g = \frac{2}{m} X_{\text{batch}}^T (X_{\text{batch}} w - y_{\text{batch}})$$

Without the $\frac{2}{m}$ the gradient is a *sum* over the batch, so it grows with the batch size: going from $m = 32$ to $m = 2048$ makes every step 64 times larger, and a step size that was safe at 32 is above $2/\lambda_{\max}$ at 2048. With the factor, the expected gradient does not depend on $m$ and you can change the batch size without retuning the step.

### Anti-Pattern 3: Calling a Run Finished Because the Loss Stopped Falling

Section 3.1 and Workflow 1 show a loss that is nearly at its minimum while the coefficients along a flat direction are still far from theirs (the Longley intercept after 50,000 as-measured steps is 0.0 against $-3.5 \times 10^6$). The loss is a poor guide to the coefficients exactly when the problem is ill-conditioned. Look at the **norm of the gradient**, at the **change in the weights** between checks, and compare with a direct solve on a small subset (`np.linalg.lstsq` on 5,000 rows is cheap).

### Anti-Pattern 4: Tuning the Step Size Before Fixing the Units

The best step size in the five-point example is 0.083 as measured and 0.5 standardised; for the Engel incomes it is $8 \times 10^{-7}$ and 0.5. A grid search over step sizes in raw units is searching a narrow range that is nine orders of magnitude from where the standardised problem lives, and the best value it finds will be wrong the moment a column changes its units. **Standardise first; then the step size is a property of the model.**

### Anti-Pattern 5: Reporting the Last Iterate of a Constant-Step SGD Run

With a constant step the last iterate sits somewhere in the noise ball (the red curve of section 4.2 jitters between 500 and 1,000 above the minimum). Use a decaying step, a larger batch near the end, or average the last iterates (Polyak averaging), and always judge on held-out data (Module 01).

---

## 9. Operational Validation Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: A training job's loss goes to NaN within the first epoch. What do you check, in order?</strong></summary>

First the step size against $2/\lambda_{\max}$: take a few power iterations on $X^T X / n$ for $\lambda_{\max}$ (or the largest singular value of a batch) and compare. Then the units: a column measured in the millions makes $\lambda_{\max}$ enormous (the stream of section 4.1 has a stable step below $10^{-12}$), so standardise, and then re-check. Then the gradient, for the missing $1/m$ factor (Anti-Pattern 2) and for a column that holds `inf` or `NaN`. Do not reach for a different optimiser before you have done the first two.

</details>

<details><summary><strong>Checkpoint 2: The loss is still falling after 10,000 steps but is far from the closed-form answer on a small sample. What is going on?</strong></summary>

The step is safe but the bowl is long: $\kappa$ is large and the flat direction needs about $\kappa/2 \times \ln(1/\varepsilon)$ steps. Compute $\kappa$ of $X^T X/n$, remove the mean, scale each column, and see whether $\kappa$ falls (Workflow 1: from $5 \times 10^7$ to 470). If it stays large after scaling, the columns are correlated (Longley: 12,220): regularise or use a direct solver; a different step size will not help.

</details>

<details><summary><strong>Checkpoint 3: A teammate says "the data does not fit in memory, so we cannot use the normal equations, we need SGD". What do you ask?</strong></summary>

How many features? The normal equations stream: $X^T X$ is a sum over chunks, so memory is $O(d^2)$ whatever $n$ is (Workflow 4: a million rows, no more than a chunk in memory). If $d$ is in the hundreds or low thousands, accumulate it in chunks and solve once: exact and with nothing to tune. If $d$ is $50{,}000$, $X^T X$ alone is 20 GB and SGD is the right tool.

</details>

### Checkpoint Quiz

1. What is the gradient of the mean squared error of a linear model, and why is its Hessian constant?
2. What is the largest stable step size, and what happens above it?
3. How does the number of steps depend on the condition number, and what are the two cheapest ways to lower $\kappa$?
4. Why does centring make the intercept and the slopes independent?
5. Why does a constant step with mini-batches not converge, and what are three ways to fix it?

<details><summary>Answers</summary>

1. $\nabla J = \frac{2}{n}X^T(Xw - y)$; differentiating once more gives $H = \frac{2}{n}X^T X$, which does not contain $w$, so the curvature is the same everywhere and one set of eigenvalues describes the whole walk.
2. $\eta < 2/\lambda_{\max}(H)$. Above it, the factor along the steepest direction, $1 - \eta\lambda_{\max}$, is below $-1$: each step overshoots by more than it corrects, the error grows exponentially and the numbers overflow.
3. Linearly: about $\frac{\kappa}{2}\ln(1/\varepsilon)$ steps at the best step. Remove the mean (it decouples the intercept and takes $\kappa$ from the mean-squared term down to the ratio of scales) and divide each column by its spread (it makes the diagonal of $X^TX/n$ equal to 1).
4. With $m = 0$ the Hessian of the one-feature problem is $2\,\mathrm{diag}(1, v)$: its off-diagonal entry is $2m$ and vanishes. With many features, the intercept's row of $X^T X$ is the column sums, which are zero for centred columns.
5. The stochastic gradient is the true gradient plus noise that does not vanish at the minimum, so the weights wander in a ball whose size is proportional to $\eta$ and inversely proportional to the batch size. Fixes: a smaller step, a larger batch, a decaying step $\eta_0/(1 + \alpha t)$ (Robbins-Monro), or averaging the last iterates.

</details>

---

## 10. Interview Practice

> [!interview]
> Why do you scale features before gradient descent, but not before solving the normal equations?

<details><summary>What a strong answer covers</summary>

- The fitted line is the same in both cases: scaling a column changes its coefficient and nothing about the predictions. What changes is the **path**: gradient descent's speed is set by $\kappa(X^TX)$, and a column in the millions and a column in the tenths make $\kappa$ huge (5.7 million for the Engel incomes as measured, 1 once standardised).
- The normal equations are solved in one go, so they do not need a good $\kappa$ for the *method* to terminate. They do need it for the *digits*: Module 00 shows the formula losing digits as $\kappa$ grows, and scaling is the cheap fix there too.
- Trees and other scale-invariant methods do not care. Regularised models do (the penalty depends on the size of a coefficient), which is another reason to standardise.

</details>

> [!interview]
> How do you pick a learning rate for a linear model, and how would you know it was wrong?

<details><summary>What a strong answer covers</summary>

- **Derive it, do not guess it.** The largest stable step is $2/\lambda_{\max}(H)$ and the best is $2/(\lambda_{\max} + \lambda_{\min})$; a few power iterations on $X^TX/n$ give $\lambda_{\max}$, and $1/\lambda_{\max}$ is always safe. After standardising, a step of 0.05 to 0.1 is usually fine.
- **Symptoms:** the loss rising and then `NaN` means too large; a smooth decline that never ends means too small or a large $\kappa$ (look at the units first); a plateau that jitters means the SGD noise floor.
- Mention that the best step depends on the units, so tuning it before standardising is wasted effort.

</details>

> [!interview]
> Your SGD model's loss has stopped falling. How do you decide it has converged?

<details><summary>What a strong answer covers</summary>

- The loss alone is not enough: on ill-conditioned problems the loss can be almost at its minimum while some coefficients are still far off (the Longley intercept is 0 against $-3.5\times10^6$ with a fit whose RMSE is 4 times the best, and on the mean-removed diabetes data the RMSE equals the minimum's while one coefficient is still 3.5% off and the gradient norm is 8.3).
- Check the **gradient norm**, the **change in the weights** over a window, and a **direct solve on a subset**; for SGD, judge on held-out data and expect a noise floor that depends on $\eta$ and the batch size.
- Say what you would do about the noise: a decaying step or iterate averaging.

</details>

> [!interview]
> A colleague says gradient descent is the only option for a regression on a billion rows. Respond.

<details><summary>What a strong answer covers</summary>

- The normal equations stream too: $X^TX$ and $X^Ty$ are sums over rows, accumulated chunk by chunk, with memory $O(d^2)$ whatever $n$ is. The real limits are $nd^2$ work, $d^2$ memory and $d^3$ for the solve.
- For $d$ in the hundreds the exact streaming solve is cheap and gives the exact answer with nothing to tune; at $d = 400$, a million rows took 52 s against 5.5 s for one SGD pass in Workflow 4, with 0.0020 against 0.0119 above the noise. For $d = 50{,}000$ the matrix alone is 20 GB, and SGD (or a sparse solver) is the right tool.
- Gradient methods also win when the model has no formula or the data must be learned online.

</details>

### Senior Drills: Proofs

1. **Prove that $0 < \eta < 2/\lambda_{\max}$ is necessary and sufficient for convergence from every starting point.** *Hint: the recurrence $w^{(t)} - w^* = (I - \eta H)^t (w^{(0)} - w^*)$, and choose $w^{(0)} - w^*$ along the top eigenvector.*
2. **Show that for one feature, gradient descent with $\eta = 1/2$ on standardised data reaches the minimum in one step.** *Hint: the Hessian is $2I$.*

<details><summary>Answers</summary>

1. Since $H$ is symmetric positive definite it has an orthonormal eigenbasis, in which $I - \eta H = \mathrm{diag}(1 - \eta\lambda_i)$ and the error along eigenvector $i$ is multiplied by $(1 - \eta\lambda_i)$ every step. If $|1 - \eta\lambda_i| < 1$ for every $i$, every component decays geometrically, so the error goes to 0 from any start: that is $0 < \eta\lambda_i < 2$ for all $i$, which is $\eta < 2/\lambda_{\max}$. Conversely, if $\eta \ge 2/\lambda_{\max}$, start with the error along the top eigenvector: it is multiplied by $1 - \eta\lambda_{\max} \le -1$ each step and its size never falls, so convergence fails for that start (and for almost every other start, which has a component along it).
2. With the mean removed and the variance 1, $H = 2\,\mathrm{diag}(1, 1) = 2I$ and $\nabla J(w) = H(w - w^*) = 2(w - w^*)$. With $\eta = 1/2$: $w - \tfrac12 \cdot 2(w - w^*) = w^*$. The best step $2/(\lambda_{\max} + \lambda_{\min}) = 2/4 = 1/2$ is exactly this case, and $\rho^* = (1 - 1)/(1 + 1) = 0$.

</details>

---

## Further Reading and Sources

- [LeCun, Bottou, Orr and Müller, "Efficient BackProp", in *Neural Networks: Tricks of the Trade*, LNCS 1524, 9 to 50 (1998)](https://doi.org/10.1007/3-540-49430-8_2) and [the paper itself](http://yann.lecun.com/exdb/publis/pdf/lecun-98b.pdf): section 4.3, "Normalizing the Inputs", gives the three rules of the introduction (checked against the text; the Crossref record was confirmed).
- [scikit-learn user guide, Stochastic Gradient Descent](https://scikit-learn.org/stable/modules/sgd.html), [`SGDRegressor`](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.SGDRegressor.html) and [`StandardScaler`](https://scikit-learn.org/stable/modules/generated/sklearn.preprocessing.StandardScaler.html) (for `partial_fit`): the advice to scale, quoted in the introduction, and the library routines of Workflow 2.
- [Boyd and Vandenberghe, *Convex Optimization*, section 9.3, "Gradient descent method"](https://web.stanford.edu/~boyd/cvxbook/): the convergence analysis of section 2 for strongly convex functions.
- [Robbins and Monro, "A Stochastic Approximation Method", *The Annals of Mathematical Statistics* 22(3):400 to 407 (1951)](https://doi.org/10.1214/aoms/1177729586): the step-size conditions of section 2 (Crossref-confirmed record).
- [Bottou, "Stochastic Gradient Descent Tricks", in *Neural Networks: Tricks of the Trade*, 421 to 436 (2012)](https://doi.org/10.1007/978-3-642-35289-8_25): practical advice on step sizes and schedules (Crossref-confirmed record).
- [Welford, "Note on a Method for Calculating Corrected Sums of Squares and Products", *Technometrics* 4(3):419 to 420 (1962)](https://doi.org/10.1080/00401706.1962.10490022): the running mean and variance of section 4.1 (Crossref-confirmed record).
- [Polyak, "Some methods of speeding up the convergence of iteration methods", *USSR Computational Mathematics and Mathematical Physics* 4(5):1 to 17 (1964)](https://doi.org/10.1016/0041-5553(64)90137-5): the heavy-ball method of the challenge (Crossref-confirmed record).
- [NIST Statistical Reference Datasets: Longley](https://www.itl.nist.gov/div898/strd/lls/data/Longley.shtml): the data and the certified coefficients of section 3.1. The [statsmodels documentation of the Engel dataset](https://www.statsmodels.org/stable/datasets/generated/engel.html) and the [scikit-learn toy datasets page](https://scikit-learn.org/stable/datasets/toy_dataset.html) describe the Engel and diabetes data (the diabetes data are loaded with `scaled=False` to keep the units they were recorded in).

## Cheat Sheet

> [!cheatsheet] Gradient descent for linear regression
> ### The moves
> - Gradient: $\nabla = \tfrac{2}{n}X^T(Xw - y)$; step $w \leftarrow w - \eta\,\nabla$.
> - The curvature of the loss is constant: $H = \tfrac{2}{n}X^T X$, so one number $L = \lambda_{\max}(H)$ sets the speed limit.
> - A fixed step is stable below $2/L$ (the largest stable step).
> - Steps to cut the error a million-fold grow with $\kappa = \lambda_{\max}/\lambda_{\min}$.
> - Mini-batch (SGD): a cheaper noisy gradient; a constant step leaves a noise ball around the minimum.
>
> ### Decide
> - Subtract the mean and divide by the spread of each column before you walk.
> - Many rows, memory-bound or streaming data: SGD or mini-batches with a decaying step.
> - Small, well-conditioned problem: solve it directly (module 00) instead of walking.
> - A loss that stalls: check $\kappa$ before you touch the step.
> - Standardising does not remove collinearity: a small $\lambda_{\min}$ stays.
>
> ### Numbers worth remembering
> - Standardised Longley: eigenvalues 0.00075 to 9.2, $\kappa = 12{,}220$, best step 0.2172.
> - The formula says 84,413 steps for a million-fold cut; the run took 84,158.
> - After that run the coefficients agree with NIST to 5.0 digits; the exact solution to 12.0.
> - Raw Longley units: largest curvature $3.46 \times 10^{11}$, so the step must be under $5.8 \times 10^{-12}$.
> - After 50,000 steps at the safe raw step the intercept is still 0.0 (NIST: $-3{,}482{,}258.6$).
> - The fit's root mean square error then is 910.6, against 228.6 at the minimum.
>
> ### Traps
> - A step that works on one scaling of the columns diverges on another.
> - The loss can look finished while the coefficients are still far from the answer.
> - A constant SGD step never settles on the exact minimum.
> - "Converged" after a fixed number of steps says nothing about $\kappa$.
>
> ### Before you ship
> - [ ] Standardise the features and keep the same scaling for new data.
> - [ ] Compute $\lambda_{\max}$ and $\kappa$ and set the step from them.
> - [ ] Stop on a tolerance on the gradient or the error, not a step count.
> - [ ] Compare the weights with a direct solve on a sample.

## Next

Continue to **[Module 02: Polynomial Features and Model Complexity](../02-polynomial-features-and-model-complexity/README.md)**, which gives the line more freedom by adding powers of $x$ as columns, and shows how the conditioning problem of this module returns with them: the columns $x$, $x^2$, $x^3$ are highly correlated, and degree-8 fits are where scaling stops being enough.

[← Previous Module](../00-ordinary-least-squares-and-normal-equation/README.md) | [Track Overview](../README.md) | [Next Module →](../02-polynomial-features-and-model-complexity/README.md)
