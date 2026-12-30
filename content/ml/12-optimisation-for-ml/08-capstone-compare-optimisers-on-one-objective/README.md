# Capstone: Compare Optimisers on One Objective

**Optional warm-up:** [Download the 12-optimisers starter and checker](/downloads/ml/12-optimisers.zip). Extract it, complete `starter.py`, and run `python check.py`. This small check prepares one skill for the full assignment below.

## What You Will Learn

- Work out by hand, for a small valley, the factor by which gradient descent shrinks the error along each direction, and why the step size must stay below 2 divided by the largest curvature.
- Build five milestones and prove each one: `python checks.py all` prints five PASS lines (two objectives with correct derivatives, four first-order methods that follow their recurrences, Newton's method and an honest minimum, a divergence edge found by bisection, a fair comparison table).
- Hand in a measured comparison of gradient descent, momentum, Nesterov, Adam and Newton on one objective: convergence curves, iterations and time to a stated tolerance, a step-size sweep that shows where each method breaks, and a written recommendation.

## Before You Start

- [Gradient Descent: Convergence and Step Sizes](../02-gradient-descent-convergence-and-step-sizes/README.md) for the step limit and the condition number this capstone measures.
- [Second-Order Methods: Newton and Quasi-Newton](../05-second-order-methods-newton-and-quasi-newton/README.md) for Newton's step and L-BFGS.
- [Stochastic Optimisation: SGD, Momentum and Adaptive Methods](../06-stochastic-optimisation-sgd-momentum-and-adaptive-methods/README.md) for momentum, Nesterov and Adam. The capstone uses the full gradient, so there is no noise to average.
- [Non-Convex Landscapes in Deep Learning](../07-non-convex-landscapes-in-deep-learning/README.md) is the lesson to read afterwards: everything here is convex, and that is what makes the numbers checkable.
- [Gradients, Jacobians and Hessians](../../02-math-for-machine-learning/04-gradients-jacobians-and-hessians/README.md) and [Eigenvalues, Eigenvectors and SVD](../../02-math-for-machine-learning/02-eigenvalues-eigenvectors-and-svd/README.md): the Hessian and its largest eigenvalue are the two things you compute. [Logistic Regression and Odds Ratios](../../03-linear-models-and-svm/04-logistic-regression-and-odds-ratios/README.md) for the loss.
- You can read Python with NumPy. Who this is for: engineers who train models with `fit()` and want to know what the optimiser behind it is doing, and when to change it.

## How to Read This Lesson

| Level | Sections | Reading time | You will be able to |
|---|---|---:|---|
| Core | In 60 Seconds, 1 to 3 | about 11 minutes | Read the assignment, predict by hand what each step size does to a small valley, and know what you must hand in |
| Hands-on | 4 to 9 and Practice | about 17 minutes of reading, plus the build (2 to 4 hours) and the practice questions | Build the five milestones, read the reference run honestly, avoid the usual mistakes in a comparison |
| Advanced | 10 and 11, and the advanced practice | about 4 minutes, optional | Derive the stability limits of the three momentum-type methods and say why a gradient tolerance can mislead |

Reading time counts the prose at 210 words a minute, with code and its output left out; the build itself takes longer.

## In 60 Seconds

An optimiser turns a loss into a trained model by taking steps, and the choice of optimiser decides how many steps. This capstone makes that choice a measurement. You compare five methods on two objectives with one stopping rule, "the loss is within 1e-6 of its minimum": a ridge-penalised logistic regression on the 569 breast-cancer tumours of scikit-learn, and a quadratic built so that its condition number (the ratio of its largest to its smallest curvature) is 1,000. Each first-order method gets its best step size from the same grid, so the table measures the method and not the luck of a learning rate. The number that tells you it worked is the iteration count in the table, and the one that tells you the table is honest is the step size at which each method stops converging, which for a quadratic you can compute before you run anything.

| Iterations to a loss within 1e-6 of the minimum | Logistic regression | Quadratic, condition number 1,000 |
|---|---:|---:|
| Gradient descent | 210 | 3,293 |
| Momentum | 150 | 184 |
| Nesterov | 112 | 432 |
| Adam | 152 | 208 |
| Newton | 8 | 1 |

> [!TIP]
> **The Golden Rule of Comparing Optimisers:** Give every method the same objective, the same stopping rule and its own best step size, and report what one iteration costs next to how many you needed. A ranking at one untuned step size ranks the step sizes.

---

## 1. The Assignment (Core)

### The Business Problem

> **A constructed scenario, not a documented case.** A team retrains a ridge-penalised logistic regression every night with a hand-written gradient-descent loop that runs for thousands of iterations. Someone proposes Adam, someone else Newton's method or L-BFGS. You are asked for a recommendation that rests on measurements, not on what each method is famous for.

You will compare the methods on two objectives, because each shows something the other hides.

| | Objective A: logistic regression | Objective B: a hard quadratic |
|---|---|---|
| The function | Mean logistic loss over 569 tumours plus $\frac{\lambda}{2}\lVert w\rVert^2$, with $\lambda = 0.001$ | $f(x) = \frac12 x^\top A x - b^\top x$, 20 unknowns |
| The data | Scikit-learn's bundled breast-cancer data (30 measurements per tumour, 357 benign and 212 malignant), standardised, plus an intercept column: 31 unknowns | Constructed by `problem.py` from a seed: eigenvalues of $A$ from 1 to 1,000, randomly rotated |
| Why it is in the assignment | A real loss. Its curvature changes from place to place | The condition number is known exactly, so the stable step limit $2/\lambda_{\max}$ can be checked |
| Minimum | Found by Newton to a gradient of 1e-12 | $A^{-1}b$ |

### The Constraints

1. **Write the methods with NumPy.** Scipy is allowed only in the reference solution, to cross-check the minimum and to count L-BFGS iterations.
2. **One stopping rule.** A method has converged at the first iteration where $f(w_k) - f^* \le 10^{-6}$. A method that has not got there in 20,000 iterations is reported as "not reached".
3. **A fair comparison.** Every first-order method chooses its step from a stated grid, the one that reaches the tolerance in the fewest iterations. Newton has no step to choose.
4. **Cost next to iterations.** Count gradient calls and Hessian calls, and measure seconds. Iterations alone hide that a Newton step costs far more than a gradient step.
5. Python 3.13, NumPy, scikit-learn only for loading the data (`problem.py`). The five checks take about ten seconds, and the reference solution about ten.

---

## 2. By Hand: One Valley, Three Step Sizes (Core)

Before any code, the one calculation that explains the rest. Take the function $f(x, y) = \tfrac12 (x^2 + 10y^2)$. Its minimum is at $(0, 0)$. It is a valley: gentle along $x$ (second derivative 1) and ten times steeper along $y$ (second derivative 10). Start at $(1, 1)$.

**The problem.** Gradient descent moves against the gradient by a step size $s$. How does the choice of $s$ change how fast we reach the minimum, and when does it stop working?

**The numbers.** The gradient is $(x, 10y)$, so one step gives $x \leftarrow x - s x$ and $y \leftarrow y - s \cdot 10 y$. Each coordinate is simply multiplied by a fixed factor:

| Step $s$ | Factor on $x$: $1 - s$ | Factor on $y$: $1 - 10s$ |
|---:|---:|---:|
| 0.10 | 0.90 | 0.00 |
| 0.18 | 0.82 | -0.80 |
| 0.20 | 0.80 | -1.00 |
| 0.21 | 0.79 | -1.10 |

**The formula.** For a quadratic with curvatures $\lambda_i$ (the eigenvalues of its Hessian) every direction is multiplied at each step by $1 - s\lambda_i$, and the method converges when every such factor is smaller than 1 in size, which means

$$0 < s < \frac{2}{\lambda_{\max}}.$$

| Symbol | Meaning |
|---|---|
| $s$ | The step size (the learning rate) |
| $\lambda_i$ | The curvature along direction $i$: here 1 and 10 |
| $\lambda_{\max}$ | The largest curvature, called $L$ in the lessons: here 10 |
| $\kappa = \lambda_{\max} / \lambda_{\min}$ | The condition number: here 10 |

**Substitution.** The limit is $2/10 = 0.2$. At $s = 0.2$ the factor on $y$ is exactly $-1$: the $y$ coordinate flips sign and never shrinks. At $s = 0.21$ it is $-1.1$ and each swing is 10% larger than the last. The step that makes the slowest factor smallest balances the two, $s = 2/(\lambda_{\max} + \lambda_{\min}) = 2/11 = 0.1818$, where both factors have size $9/11 = 0.818$.

**Questions to answer before you run anything:**

- At $s = 0.1$ the $y$ coordinate is solved in one step. Why is that still the slow choice?
- What does the factor $-0.80$ at $s = 0.18$ look like on the picture?
- If the steep curvature were 100 instead of 10, what would the best step be, and how many times slower would the method get?

**Predict.** For the four steps 0.1, 0.18, 0.2 and 0.21, how many steps does it take to bring $f$ to 1e-6 or below? Write your answer down, then run the program.

<details>
<summary>Answer to Predict</summary>

0.18 is fastest with 36 steps. The "safe" 0.1 takes 63, because $x$ shrinks only by 0.9 per step. At 0.2 the program never gets there: $y$ keeps its size and only its sign changes. At 0.21 it blows up.

</details>

**Run.**

```python
"""by_hand.py: gradient descent on f(x, y) = (x^2 + 10 y^2) / 2, started at (1, 1). Standard library only.
The gradient is (x, 10 y), so one step with step size s turns x into (1 - s) x and y into (1 - 10 s) y."""


def f(x, y):
    return (x * x + 10 * y * y) / 2


def run(step, limit=300):
    x, y = 1.0, 1.0
    path = [(x, y)]
    for k in range(1, limit + 1):
        x, y = x - step * x, y - step * 10 * y
        path.append((x, y))
        if f(x, y) <= 1e-6:
            return path, k
        if f(x, y) > 1e6:
            return path, None
    return path, None


print("minimum at (0, 0); L = 10 (the largest second derivative), so the 'safe' step is 1/L = 0.1 and the edge is 2/L = 0.2")
print(f"{'step':>5} {'factor on x':>12} {'factor on y':>12}   first iterates (x, y)                         steps until f <= 1e-6")
for step in (0.1, 0.18, 0.2, 0.21):
    path, steps = run(step)
    shown = "  ".join(f"({x:+.3f},{y:+.3f})" for x, y in path[1:4])
    where = f"{steps}" if steps else ("never: it blew up" if f(*path[-1]) > 1e6 else "not within 300")
    print(f"{step:>5} {1 - step:>12.2f} {1 - 10 * step:>12.2f}   {shown}  {where}")
```

Output:

```text
minimum at (0, 0); L = 10 (the largest second derivative), so the 'safe' step is 1/L = 0.1 and the edge is 2/L = 0.2
 step  factor on x  factor on y   first iterates (x, y)                         steps until f <= 1e-6
  0.1         0.90         0.00   (+0.900,+0.000)  (+0.810,+0.000)  (+0.729,+0.000)  63
 0.18         0.82        -0.80   (+0.820,-0.800)  (+0.672,+0.640)  (+0.551,-0.512)  36
  0.2         0.80        -1.00   (+0.800,-1.000)  (+0.640,+1.000)  (+0.512,-1.000)  not within 300
 0.21         0.79        -1.10   (+0.790,-1.100)  (+0.624,+1.210)  (+0.493,-1.331)  never: it blew up
```

![Contour lines of an elongated valley. The path for step 0.1 drops to y = 0 in one move and then creeps along x. The path for step 0.18 zigzags across the valley with shrinking swings. The path for step 0.21 swings across with growing size.](images/by-hand-paths.svg)

*Gradient descent on the valley, three step sizes (figure script `m12_08_capstone_optimisers.py`).*

**Explain.** At 0.1 the steep direction is finished at once and the gentle direction sets the speed, 0.9 per step. Raising the step speeds up $x$ but makes $y$ overshoot; the best step is where the two factors have the same size. The picture shows the swings. If the steep curvature were 100, the limit would be 0.02 and the best step $2/101 = 0.0198$, with a factor of $99/101 = 0.980$ per step: the number of steps grows about ten times, in step with the condition number. Every later number in this capstone is a version of that sentence.

---

## 3. What You Hand In and How It Is Checked (Core)

### Deliverables

1. **`solution.py`**, the starter of section 4 with every TODO filled in. `python solution.py` prints five "ran" lines.
2. **Five PASS lines** from `python checks.py all`.
3. **Convergence curves**, one picture with two panels (one per objective): the gap $f - f^*$ against the iteration on log scales, the five methods at their tuned step, a dotted line at the tolerance, axes labelled, and the iteration counts in the legend.
4. **A table** of tuned step, iterations to the tolerance, gradient calls, Hessian calls and seconds, for the five methods on both objectives.
5. **A step-size sweep** for gradient descent on the quadratic: the largest step that does not diverge, found by bisection, set beside $2/\lambda_{\max}$, and the gap after a fixed number of iterations at steps below and above it.
6. **`notes.md`**, at most twelve lines: your recommendation for the nightly job, the two numbers from your table that support it, and one condition under which you would change it.

### Milestones and Their Checks

Work in this order. Each check is a few `assert` lines in `checks.py` (read it: it is short), and a failing assert says what is wrong.

| Milestone | You write | The check asserts |
|---|---|---|
| M1 Objectives | `make_logistic`, `make_quadratic` | $f(0) = \log 2$; the gradient and Hessian agree with finite differences at random points; $L$ equals the largest eigenvalue of $X^\top X/(4n) + \lambda$ and bounds the Hessian everywhere; the quadratic's gradient vanishes at $A^{-1}b$ |
| M2 First-order methods | `gradient_descent`, `momentum`, `nesterov`, `adam` | Gradient descent follows $x_k - x^* = (I - sA)^k (x_0 - x^*)$ to 1e-9; momentum and Nesterov follow their three-term recurrences on a one-dimensional quadratic; Adam's first step has size exactly the step; `stop` is honoured |
| M3 Newton | `newton`, `optimum`, `iterations_to_tolerance` | One step on a quadratic; at most 12 on the logistic loss, with the loss never going up; the optimum has a gradient below 1e-10; the first index inside the tolerance, or `None` |
| M4 Step sizes | `sweep`, `diverges`, `divergence_edge` | Gradient descent does not diverge at $1.9/L$ and does at $2.1/L$; the bisected edge is within 1% of $2/L$; heavy ball and Nesterov edges are within 2% of the formulas of section 10 |
| M5 Comparison | `tuned`, `comparison` | Five rows in a fixed order with the right keys; Newton needs fewer iterations than every other method; the tuned step is no slower than the untuned one and at least halves gradient descent's count on the logistic loss; the gradient-descent row can be reproduced from its step |

### The Rubric

| Criterion | Weight | Evidence |
|---|---:|---|
| Objectives correct and checked against finite differences | 10 | M1 |
| Four first-order methods follow their recurrences | 15 | M2 |
| Newton and an exact minimum; tolerance measured on $f - f^*$ | 10 | M3; read your code: is the stopping rule on the gap? |
| Divergence edge found by bisection and compared with $2/\lambda_{\max}$ | 20 | M4, deliverable 5 |
| Fair comparison: tuned step per method, same tolerance, iterations and cost reported | 20 | M5, deliverable 4 |
| Convergence curves readable: log scales, labels, tolerance line | 10 | Read your figure |
| The recommendation uses numbers you measured and names a condition that would change it | 10 | Read `notes.md` |
| Code another person can run and read | 5 | `python solution.py` prints no TODO |

---

## 4. Starter Files (Hands-on)

Versions used for every output in this lesson: Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0 (only for `load_breast_cancer`), SciPy 1.18.1 (only in the reference solution). Make a folder with `problem.py` and `checks.py` below, and `solution.py` as your own file.

### The problem: `problem.py`

Do not edit it. It holds the constants every file shares, the data, the quadratic, and a helper that counts gradient and Hessian calls.

```python
"""problem.py: the two objectives of the capstone and the constants every file shares. Do not edit; write your code in solution.py.
Needs numpy and scikit-learn (for the bundled breast-cancer data set only)."""
from collections import namedtuple

import numpy as np
from sklearn.datasets import load_breast_cancer

LAM = 1e-3            # ridge strength of the logistic loss: the loss is strongly convex with mu >= LAM
TOL = 1e-6            # "converged" means f(w) - f* <= TOL
MAX_ITER = 20_000     # a method that has not reached TOL by then is reported as "not reached"

# One objective: f(w) -> float, grad(w) -> vector, hess(w) -> matrix, L = a constant with grad Lipschitz (the safe step is 1 / L)
Objective = namedtuple("Objective", "f grad hess L")


def load_data():
    """569 tumours, 30 measurements each, standardised, plus a column of ones for the intercept. y is 1 for benign, 0 for malignant."""
    data = load_breast_cancer()
    X = (data.data - data.data.mean(axis=0)) / data.data.std(axis=0)
    return np.hstack([X, np.ones((len(X), 1))]), data.target.astype(float)


def quadratic_problem(d=20, kappa=1000.0, seed=0):
    """A hard quadratic f(x) = 1/2 x'Ax - b'x. The eigenvalues of A are spaced evenly on a log scale from 1 to kappa, the eigenvectors are a
    seeded random rotation, and b = A x* for a seeded random x*, so the minimiser is known and the problem is as badly conditioned as you ask."""
    rng = np.random.default_rng(seed)
    Q, _ = np.linalg.qr(rng.normal(size=(d, d)))
    A = (Q * np.geomspace(1.0, kappa, d)) @ Q.T
    A = (A + A.T) / 2
    return A, A @ rng.normal(size=d)


def count_calls(obj):
    """Wrap an Objective so that every call of grad and hess is counted. Returns (wrapped objective, counts) where counts is a dict."""
    counts = {"grad": 0, "hess": 0}

    def grad(w):
        counts["grad"] += 1
        return obj.grad(w)

    def hess(w):
        counts["hess"] += 1
        return obj.hess(w)

    return Objective(obj.f, grad, hess, obj.L), counts
```

Before any optimiser touches the two objectives, look at them. This program uses the reference solution's objectives, so it works once you have your own M1 (or run it against the reference solution of section 7).

```python
"""inspect_problem.py: what the two objectives look like before any optimiser touches them."""
import numpy as np

import sklearn
from problem import LAM, load_data, quadratic_problem
from reference_solution import make_logistic, make_quadratic, optimum

print(f"numpy {np.__version__}, scikit-learn {sklearn.__version__}")
X, y = load_data()
logistic = make_logistic(X, y, LAM)
w_star, f_star = optimum(logistic, np.zeros(X.shape[1]))
eigenvalues = np.linalg.eigvalsh(logistic.hess(w_star))
print(f"logistic: {X.shape[0]} rows, {X.shape[1]} columns (30 measurements and an intercept), {int(y.sum())} benign and {int(len(y) - y.sum())} malignant")
print(f"  f(0) = {logistic.f(np.zeros(X.shape[1])):.6f} (log 2 = {np.log(2):.6f}), f* = {f_star:.6f}")
print(f"  L = {logistic.L:.4f}; the loss is at least {LAM} strongly convex, so kappa is at most {logistic.L / LAM:,.0f}")
print(f"  at the optimum the Hessian has eigenvalues from {eigenvalues[0]:.5f} to {eigenvalues[-1]:.5f}: local kappa {eigenvalues[-1] / eigenvalues[0]:.0f}")
print(f"  2 / L = {2 / logistic.L:.3f}, but 2 / (largest eigenvalue at the optimum) = {2 / eigenvalues[-1]:.2f}")
A, b = quadratic_problem()
quadratic = make_quadratic(A, b)
eigenvalues = np.linalg.eigvalsh(A)
print(f"quadratic: {len(b)} unknowns, eigenvalues from {eigenvalues[0]:.1f} to {eigenvalues[-1]:.1f}, kappa {eigenvalues[-1] / eigenvalues[0]:,.0f}, 2 / lambda_max = {2 / eigenvalues[-1]:.4f}")
```

```text
numpy 2.6.0, scikit-learn 1.10.0
logistic: 569 rows, 31 columns (30 measurements and an intercept), 357 benign and 212 malignant
  f(0) = 0.693147 (log 2 = 0.693147), f* = 0.059829
  L = 3.3214; the loss is at least 0.001 strongly convex, so kappa is at most 3,321
  at the optimum the Hessian has eigenvalues from 0.00100 to 0.13985: local kappa 140
  2 / L = 0.602, but 2 / (largest eigenvalue at the optimum) = 14.30
quadratic: 20 unknowns, eigenvalues from 1.0 to 1000.0, kappa 1,000, 2 / lambda_max = 0.0020
```

Two numbers matter later. The safe limit $2/L = 0.602$ is computed from the worst curvature the loss can have anywhere, while near the minimum the largest curvature is only 0.14, which would allow a step of 14.30. And the logistic loss has a condition number of at most 3,321 by the safe bound but 140 where it matters.

### Your starting point: `solution.py`

```python
"""solution.py: your capstone. Fill in the TODOs in order. `python solution.py` lists what is still open; `python checks.py 1` (then 2 to 5) tests one milestone."""
import time

import numpy as np

from problem import LAM, MAX_ITER, TOL, Objective, count_calls, load_data, quadratic_problem

STEPS = np.geomspace(0.5, 64.0, 15)       # first-order step sizes, in units of 1 / L (the grid contains 1)
ADAM_STEPS = np.geomspace(1e-3, 3.0, 15)  # Adam's step is a distance in parameter space, so it gets its own grid
EDGE_ITERATIONS = 3000                    # how long a run must stay under control to count as stable


# ---------------------------------------------------------------- M1: the two objectives
def make_logistic(X, y, lam):
    """TODO M1: return Objective(f, grad, hess, L) for the mean logistic loss over the rows of X plus lam/2 |w|^2.
    f(w) = mean(log(1 + e^z) - y z) + lam/2 w.w with z = X w. L: the largest eigenvalue of X'X / (4 n), plus lam."""
    raise NotImplementedError("the logistic loss, its gradient, its Hessian and L")


def make_quadratic(A, b):
    """TODO M1: return Objective(f, grad, hess, L) for f(x) = 1/2 x'Ax - b'x. L is the largest eigenvalue of A."""
    raise NotImplementedError("the quadratic and its derivatives")


# ---------------------------------------------------------------- M2: four first-order methods
# Each returns (final point, numpy array of f at w_0, w_1, ..., w_k). `stop(f_value)` is checked before every iteration; if it returns True, stop.
def gradient_descent(obj, w0, step, n_iter, stop=None):
    """TODO M2: w <- w - step grad(w)."""
    raise NotImplementedError("gradient descent")


def momentum(obj, w0, step, n_iter, beta=0.9, stop=None):
    """TODO M2: heavy ball. v <- beta v - step grad(w); w <- w + v, with v starting at 0."""
    raise NotImplementedError("momentum")


def nesterov(obj, w0, step, n_iter, beta=0.9, stop=None):
    """TODO M2: y <- w + beta (w - w_previous); w <- y - step grad(y). w_previous starts equal to w."""
    raise NotImplementedError("Nesterov momentum")


def adam(obj, w0, step, n_iter, beta1=0.9, beta2=0.999, eps=1e-8, stop=None):
    """TODO M2: Adam with bias correction: m, v running averages of g and g*g; w <- w - step * (m / (1 - beta1^t)) / (sqrt(v / (1 - beta2^t)) + eps)."""
    raise NotImplementedError("Adam")


# ---------------------------------------------------------------- M3: Newton, the optimum, and what "reached the tolerance" means
def newton(obj, w0, n_iter=50, grad_tol=1e-12, stop=None):
    """TODO M3: w <- w - solve(hess(w), grad(w)). Stop when the gradient norm is at most grad_tol or stop(f) is True. Same return as the others."""
    raise NotImplementedError("Newton's method")


def optimum(obj, w0):
    """TODO M3: return (w*, f*) found by Newton to a gradient of 1e-12."""
    raise NotImplementedError("the minimiser and the minimum")


def iterations_to_tolerance(history, f_star, tol=TOL):
    """TODO M3: the first index k with history[k] - f_star <= tol, or None if there is none."""
    raise NotImplementedError("count to the tolerance")


# ---------------------------------------------------------------- M4: step sizes and the divergence edge
def stopper(f_star):
    """Stop a run when it has converged, or has blown up (not finite, or far above anything sensible)."""
    return lambda value: value - f_star <= TOL or not np.isfinite(value) or value > 1e8


def sweep(optimiser, obj, w0, f_star, steps, **kwargs):
    """TODO M4: for every step run optimiser(obj, w0, step, MAX_ITER, stop=stopper(f_star), **kwargs) and return one dict per step with the keys
    "step", "iterations" (to tolerance, None if not reached) and "final_gap" (last f minus f_star)."""
    raise NotImplementedError("one run per step size")


def diverges(optimiser, obj, w0, f_star, step, n_iter=EDGE_ITERATIONS, **kwargs):
    """TODO M4: run n_iter iterations (no stop rule) and return True when the final gap f - f_star is larger than the starting gap, or is not finite."""
    raise NotImplementedError("did it blow up?")


def divergence_edge(optimiser, obj, w0, f_star, lo, hi, **kwargs):
    """TODO M4: bisection. lo is stable, hi diverges; return the largest step you can show does not diverge, to better than 0.5%."""
    raise NotImplementedError("bisect the divergence edge")


# ---------------------------------------------------------------- M5: the comparison
def tuned(optimiser, obj, w0, f_star, steps, **kwargs):
    """TODO M5: the step on the grid that reaches the tolerance in the fewest iterations (use sweep), or None if none does."""
    raise NotImplementedError("pick the best step")


def comparison(obj, w0, f_star):
    """TODO M5: one dict per method, in the order gradient descent, momentum, nesterov, adam, newton, with the keys method, step (None for Newton),
    iterations (to tolerance, None if not reached), gradient_calls, hessian_calls (from count_calls) and seconds (time.perf_counter).
    First-order steps come from tuned() on STEPS / obj.L (Adam: ADAM_STEPS); every method is run once more at its step, with a counted objective."""
    raise NotImplementedError("the table")


def main():
    X, y = load_data()
    A, b = quadratic_problem()
    state = {}

    def m1():
        state["problems"] = {"logistic": (make_logistic(X, y, LAM), np.zeros(X.shape[1])), "quadratic": (make_quadratic(A, b), np.zeros(len(b)))}

    def m2():
        for obj, w0 in state["problems"].values():
            for method in (gradient_descent, momentum, nesterov, adam):
                method(obj, w0, 0.5 / obj.L if method is not adam else 0.01, 10)

    def m3():
        state["optimum"] = {name: optimum(obj, w0)[1] for name, (obj, w0) in state["problems"].items()}

    def m4():
        obj, w0 = state["problems"]["quadratic"]
        edge = divergence_edge(gradient_descent, obj, w0, state["optimum"]["quadratic"], 0.1 / obj.L, 100 / obj.L) * obj.L
        print(f"    gradient descent on the quadratic stays stable up to {edge:.2f}/L")

    def m5():
        for name, (obj, w0) in state["problems"].items():
            print("   ", name, [(r["method"], r["iterations"]) for r in comparison(obj, w0, state["optimum"][name])])

    for name, step in (("M1 the two objectives", m1), ("M2 four first-order methods", m2), ("M3 Newton and the optimum", m3),
                       ("M4 step sizes and the divergence edge", m4), ("M5 the comparison table", m5)):
        try:
            step()
            print(f"ran   {name}")
        except NotImplementedError as todo:
            print(f"TODO  {name}: {todo}")
        except KeyError:
            print(f"wait  {name}: an earlier step is still open")


if __name__ == "__main__":
    main()
```

`python solution.py` runs, and says what is open:

```text
TODO  M1 the two objectives: the logistic loss, its gradient, its Hessian and L
wait  M2 four first-order methods: an earlier step is still open
wait  M3 Newton and the optimum: an earlier step is still open
wait  M4 step sizes and the divergence edge: an earlier step is still open
wait  M5 the comparison table: an earlier step is still open
```

### The checks: `checks.py`

```python
"""checks.py: the capstone's milestone checks. Each milestone is a few asserts; a failing assert says what is wrong.
Usage: python checks.py 3            (one milestone)
       python checks.py all          (all five)
       python checks.py all reference_solution    (check another module than solution.py)"""
import importlib
import sys

import numpy as np

from problem import LAM, TOL, load_data, quadratic_problem


def close(a, b, tol, message):
    assert np.allclose(a, b, rtol=tol, atol=tol), message


def setup(sol):
    X, y = load_data()
    A, b = quadratic_problem()
    logistic, quadratic = sol.make_logistic(X, y, LAM), sol.make_quadratic(A, b)
    x_star = np.linalg.solve(A, b)
    return X, y, A, b, logistic, quadratic, x_star


def m1(sol):
    X, y, A, b, logistic, quadratic, x_star = setup(sol)
    n, d = X.shape
    rng = np.random.default_rng(1)
    assert abs(logistic.f(np.zeros(d)) - np.log(2)) < 1e-12, f"f(0) must be log 2 = {np.log(2):.6f}, got {logistic.f(np.zeros(d)):.6f}"
    for _ in range(3):
        w, e = rng.normal(scale=0.3, size=d), np.eye(d)
        fd_grad = np.array([(logistic.f(w + 1e-6 * e[i]) - logistic.f(w - 1e-6 * e[i])) / 2e-6 for i in range(d)])
        close(logistic.grad(w), fd_grad, 1e-6, "the logistic gradient does not match finite differences of f")
        fd_hess = np.array([(logistic.grad(w + 1e-6 * e[i]) - logistic.grad(w - 1e-6 * e[i])) / 2e-6 for i in range(d)])
        close(logistic.hess(w), fd_hess, 1e-5, "the logistic Hessian does not match finite differences of the gradient")
        assert np.linalg.eigvalsh(logistic.hess(w))[-1] <= logistic.L + 1e-9, "L must be at least the largest Hessian eigenvalue anywhere"
    close(logistic.L, np.linalg.eigvalsh(logistic.hess(np.zeros(d)))[-1], 1e-9, "L should equal the largest eigenvalue of X'X/(4n) + lam: the Hessian at w = 0")
    close(quadratic.grad(x_star), np.zeros(len(b)), 1e-8, "the gradient of the quadratic must vanish at A^-1 b")
    close(quadratic.f(x_star), -0.5 * b @ x_star, 1e-10, "f at the minimiser of 1/2 x'Ax - b'x must be -1/2 b'x*")
    close(quadratic.L, np.linalg.eigvalsh(A)[-1], 1e-10, "L of the quadratic is the largest eigenvalue of A")


def m2(sol):
    X, y, A, b, logistic, quadratic, x_star = setup(sol)
    d = len(b)
    x0, step = np.zeros(d), 1 / quadratic.L
    w, history = sol.gradient_descent(quadratic, x0, step, 5)
    close(w, x_star + np.linalg.matrix_power(np.eye(d) - step * A, 5) @ (x0 - x_star), 1e-9, "gradient descent must follow x_k - x* = (I - step A)^k (x_0 - x*)")
    assert len(history) == 6 and abs(history[0] - quadratic.f(x0)) < 1e-12, "history must hold f at w_0, w_1, ..., w_k: 6 values for 5 iterations"
    assert len(sol.gradient_descent(quadratic, x0, step, 50, stop=lambda value: True)[1]) == 1, "stop(f) is checked before each iteration; True at once means no iteration"
    a, eta, beta = 2.0, 0.1, 0.5                           # one dimension, f = x^2: three-term recurrences written out
    one = sol.make_quadratic(np.array([[a]]), np.array([0.0]))
    x = [1.0, 1.0]
    for _ in range(10):
        x.append((1 + beta - eta * a) * x[-1] - beta * x[-2])
    close(sol.momentum(one, np.array([1.0]), eta, 10, beta=beta)[0], x[-1], 1e-10, "momentum must satisfy x_(k+1) = (1 + beta - step a) x_k - beta x_(k-1)")
    x = [1.0, 1.0]
    for _ in range(10):
        x.append((1 + beta) * (1 - eta * a) * x[-1] - beta * (1 - eta * a) * x[-2])
    close(sol.nesterov(one, np.array([1.0]), eta, 10, beta=beta)[0], x[-1], 1e-10, "Nesterov must satisfy x_(k+1) = (1 + beta)(1 - step a) x_k - beta (1 - step a) x_(k-1)")
    first = sol.adam(one, np.array([1.0]), 0.01, 1)[0]
    assert abs(abs(first[0] - 1.0) - 0.01) < 1e-8, f"with bias correction Adam's first step moves by exactly the step size, here 0.01; yours moved {abs(first[0] - 1.0):.6f}"
    for method in (sol.momentum, sol.nesterov, sol.adam):
        history = method(logistic, np.zeros(X.shape[1]), 0.1, 200)[1]
        assert history[-1] < history[0], f"{method.__name__} did not lower the logistic loss in 200 iterations with step 0.1"


def m3(sol):
    X, y, A, b, logistic, quadratic, x_star = setup(sol)
    w, history = sol.newton(quadratic, np.zeros(len(b)))
    close(w, x_star, 1e-8, "Newton on a quadratic must land on the minimiser in one step")
    assert len(history) <= 3, f"Newton on a quadratic needs one step, yours took {len(history) - 1}"
    w_star, f_star = sol.optimum(logistic, np.zeros(X.shape[1]))
    assert np.linalg.norm(logistic.grad(w_star)) <= 1e-10, "optimum() must return a point where the gradient is below 1e-10"
    _, history = sol.newton(logistic, np.zeros(X.shape[1]))
    assert len(history) - 1 <= 12, f"Newton on the logistic loss should need about 10 iterations, yours needed {len(history) - 1}"
    assert np.all(np.diff(history) <= 1e-12), "Newton's loss went up on this problem; check the sign of the step"
    assert sol.iterations_to_tolerance(np.array([5.0, 3.0, 1.0001, 1.0000005, 1.0]), 1.0) == 3, "the first index where f - f* <= 1e-6, here 3"
    assert sol.iterations_to_tolerance(np.array([5.0, 4.0, 3.0]), 1.0) is None, "a run that never gets there returns None"


def m4(sol):
    X, y, A, b, logistic, quadratic, x_star = setup(sol)
    L, x0 = quadratic.L, np.zeros(len(b))
    f_star = quadratic.f(x_star)
    assert not sol.diverges(sol.gradient_descent, quadratic, x0, f_star, 1.9 / L), "step 1.9/L is below 2/L: gradient descent must not diverge"
    assert sol.diverges(sol.gradient_descent, quadratic, x0, f_star, 2.1 / L), "step 2.1/L is above 2/L: gradient descent must diverge"
    edge = sol.divergence_edge(sol.gradient_descent, quadratic, x0, f_star, 0.5 / L, 4 / L)
    assert abs(edge * L / 2 - 1) < 0.01, f"the edge for gradient descent on a quadratic is 2/L, you found {edge * L:.3f}/L"
    for method, beta, predicted in ((sol.momentum, 0.9, 2 * 1.9), (sol.nesterov, 0.9, (2 + 2 * 0.9) / (1 + 2 * 0.9))):
        edge = sol.divergence_edge(method, quadratic, x0, f_star, 0.1 / L, 8 / L, beta=beta)
        assert abs(edge * L / predicted - 1) < 0.02, f"{method.__name__}: the predicted edge is {predicted:.3f}/L, you found {edge * L:.3f}/L"
    rows = sol.sweep(sol.gradient_descent, quadratic, x0, f_star, [0.5 / L, 1 / L, 2.5 / L])
    assert [set(row) >= {"step", "iterations", "final_gap"} for row in rows] == [True] * 3, "each sweep row needs the keys step, iterations and final_gap"
    assert rows[0]["iterations"] and rows[1]["iterations"] and rows[1]["iterations"] < rows[0]["iterations"], "a larger safe step must need fewer iterations"
    assert rows[2]["iterations"] is None, "a step above 2/L never reaches the tolerance"


def m5(sol):
    X, y, A, b, logistic, quadratic, x_star = setup(sol)
    for name, obj, w0 in (("logistic", logistic, np.zeros(X.shape[1])), ("quadratic", quadratic, np.zeros(len(b)))):
        f_star = sol.optimum(obj, w0)[1]
        rows = {row["method"]: row for row in sol.comparison(obj, w0, f_star)}
        assert list(rows) == ["gradient descent", "momentum", "nesterov", "adam", "newton"], f"{name}: the methods, in this order, are gradient descent, momentum, nesterov, adam, newton"
        for row in rows.values():
            assert set(row) >= {"method", "step", "iterations", "gradient_calls", "hessian_calls", "seconds"} and row["seconds"] > 0, f"{name}: a row is missing a key"
            assert row["iterations"] is None or row["gradient_calls"] >= row["iterations"], f"{name}: {row['method']} cannot reach the tolerance with fewer gradients than iterations"
            if row["method"] != "newton":
                assert row["hessian_calls"] == 0, f"{name}: {row['method']} must not touch the Hessian"
        assert rows["newton"]["iterations"] is not None and rows["newton"]["iterations"] <= (12 if name == "logistic" else 2), f"{name}: Newton needs about 10 iterations on the logistic loss and 1 on a quadratic"
        assert rows["newton"]["hessian_calls"] >= 1, f"{name}: Newton uses the Hessian"
        for method in ("gradient descent", "momentum", "nesterov", "adam"):
            assert rows[method]["iterations"] is not None, f"{name}: {method} should reach the tolerance with a tuned step"
            assert rows["newton"]["iterations"] < rows[method]["iterations"], f"{name}: Newton must need fewer iterations than {method}"
        for method, optimiser in (("gradient descent", sol.gradient_descent), ("momentum", sol.momentum), ("nesterov", sol.nesterov), ("adam", sol.adam)):
            safe_step = 0.01 if method == "adam" else 1 / obj.L
            at_safe = sol.iterations_to_tolerance(optimiser(obj, w0, safe_step, 20_000, stop=sol.stopper(f_star))[1], f_star)
            assert at_safe is None or rows[method]["iterations"] <= at_safe, f"{name}: the tuned step of {method} is slower than the untuned step {safe_step:.3g}"
            if name == "logistic" and method == "gradient descent":
                assert rows[method]["iterations"] <= at_safe / 2, f"{name}: tuning the step should at least halve the iterations that step 1/L needs ({at_safe:,})"
        again = sol.gradient_descent(obj, w0, rows["gradient descent"]["step"], 20_000, stop=sol.stopper(f_star))[1]
        assert sol.iterations_to_tolerance(again, f_star) == rows["gradient descent"]["iterations"], f"{name}: the table's gradient-descent row cannot be reproduced from its step"
        if name == "quadratic":
            assert rows["gradient descent"]["step"] < 2 / obj.L, "a tuned gradient-descent step on a quadratic must stay below 2/L"
            assert rows["momentum"]["iterations"] < rows["gradient descent"]["iterations"] / 3, "momentum should be several times faster than gradient descent on kappa = 1000"
            assert rows["nesterov"]["iterations"] < rows["gradient descent"]["iterations"] / 3, "Nesterov should be several times faster than gradient descent on kappa = 1000"


CHECKS = {"1": ("M1 the two objectives", m1), "2": ("M2 four first-order methods", m2), "3": ("M3 Newton and the optimum", m3),
          "4": ("M4 step sizes and the divergence edge", m4), "5": ("M5 the comparison table", m5)}

if __name__ == "__main__":
    which = sys.argv[1] if len(sys.argv) > 1 else "all"
    sol = importlib.import_module(sys.argv[2] if len(sys.argv) > 2 else "solution")
    failed = 0
    for key in (CHECKS if which == "all" else [which]):
        name, check = CHECKS[key]
        try:
            check(sol)
            print(f"PASS  {name}")
        except NotImplementedError as todo:
            failed += 1
            print(f"TODO  {name}: {todo}")
        except AssertionError as problem:
            failed += 1
            print(f"FAIL  {name}: {problem}")
    sys.exit(1 if failed else 0)
```

On the starter, a check reports what is missing instead of failing mysteriously:

```text
TODO  M1 the two objectives: the logistic loss, its gradient, its Hessian and L
```

---

## 5. What Goes Wrong: Four Measured Mistakes (Hands-on)

These are the mistakes the checks and the rubric are built to catch. Each is a reproduced experiment on the two objectives of this lesson. Try to predict each result first.

### 5.1 Comparing at One Untuned Step

**Predict.** Run all four first-order methods at one step, $1/L$ (and 0.01 for Adam), and again at each method's best step on the grid. Does the ranking stay the same?

```python
"""fair.py: the same four methods at one untuned step, and at the best step on the grid. Iterations to f - f* <= 1e-6 (None: not within 20,000)."""
import numpy as np

from problem import LAM, MAX_ITER, load_data, quadratic_problem
from reference_solution import (ADAM_STEPS, STEPS, adam, gradient_descent, iterations_to_tolerance, make_logistic, make_quadratic, momentum, nesterov,
                                optimum, stopper, tuned)

X, y = load_data()
A, b = quadratic_problem()
for name, obj, w0 in (("logistic", make_logistic(X, y, LAM), np.zeros(X.shape[1])), ("quadratic", make_quadratic(A, b), np.zeros(len(b)))):
    f_star = optimum(obj, w0)[1]
    print(f"\n{name}: untuned (step 1/L; Adam 0.01) against tuned")
    print(f"{'method':<18} {'untuned':>8} {'tuned':>8} {'tuned step':>11}")
    for label, method in (("gradient descent", gradient_descent), ("momentum", momentum), ("nesterov", nesterov), ("adam", adam)):
        untuned_step = 0.01 if method is adam else 1 / obj.L
        grid = ADAM_STEPS if method is adam else STEPS / obj.L
        counts = []
        for step in (untuned_step, tuned(method, obj, w0, f_star, grid)):
            counts.append(iterations_to_tolerance(method(obj, w0, step, MAX_ITER, stop=stopper(f_star))[1], f_star))
        print(f"{label:<18} {counts[0]:>8,} {counts[1]:>8,} {(f'{step:.3g}' if method is adam else f'{step * obj.L:.2f}/L'):>11}")
```

```text

logistic: untuned (step 1/L; Adam 0.01) against tuned
method              untuned    tuned  tuned step
gradient descent      9,526      210     45.25/L
momentum                904      150     32.00/L
nesterov                914      112     22.63/L
adam                  3,201      152       0.956

quadratic: untuned (step 1/L; Adam 0.01) against tuned
method              untuned    tuned  tuned step
gradient descent      4,658    3,293      1.41/L
momentum                427      184      2.83/L
nesterov                432      432      1.00/L
adam                  3,561      208       0.305
```

**Explain.** At the untuned step gradient descent needs 9,526 iterations on the logistic loss and Nesterov 914, a gap of ten times that looks like a verdict on the methods. Tuned, the counts are 210 and 112: the ratio shrinks to under two. Most of the gap was the step size. On the quadratic, Nesterov's count does not change at all (432 both times) because $1/L$ is already on its grid and is its best. A comparison has to tune every method the same way, or it ranks the learning rates.

### 5.2 A Step Above the Divergence Edge

**Predict.** For a quadratic the limit for gradient descent is $2/\lambda_{\max}$. Momentum lets you raise the step before diverging. Predict the three edges for $\beta = 0.9$ (the formulas are in section 10, or guess), then run the bisection from your M4.

```python
"""edges.py: the divergence edge, predicted and measured. For a quadratic with largest eigenvalue L the stability limits of the three methods are
   gradient descent  2 / L
   heavy ball        2 (1 + beta) / L
   Nesterov          (2 + 2 beta) / ((1 + 2 beta) L)
and bisection on 'does it blow up within 3000 iterations?' should land on them."""
import numpy as np

from problem import LAM, load_data, quadratic_problem
from reference_solution import (divergence_edge, gradient_descent, make_logistic, make_quadratic, momentum, nesterov, optimum)

A, b = quadratic_problem()
quadratic = make_quadratic(A, b)
x0 = np.zeros(len(b))
f_star = optimum(quadratic, x0)[1]
L, beta = quadratic.L, 0.9
print(f"quadratic, L = {L:.1f}; steps in units of 1/L")
print(f"{'method':<18} {'predicted':>10} {'measured':>9}")
for name, method, predicted in (("gradient descent", gradient_descent, 2.0), ("heavy ball", momentum, 2 * (1 + beta)), ("nesterov", nesterov, (2 + 2 * beta) / (1 + 2 * beta))):
    kwargs = {} if method is gradient_descent else {"beta": beta}
    edge = divergence_edge(method, quadratic, x0, f_star, 0.1 / L, 8 / L, **kwargs)
    print(f"{name:<18} {predicted:>10.3f} {edge * L:>9.3f}")

X, y = load_data()
logistic = make_logistic(X, y, LAM)
w0 = np.zeros(X.shape[1])
w_star, f_star = optimum(logistic, w0)
top = np.linalg.eigvalsh(logistic.hess(w_star))[-1]
print(f"\nlogistic loss, gradient descent: 2 / L = {2 / logistic.L:.3f} is safe from anywhere; 2 / (largest Hessian eigenvalue at the optimum) = {2 / top:.2f} = {2 * logistic.L / top:.1f}/L")
print("it does not blow up above the edge (the log loss grows only linearly): the iterate keeps jumping across the valley and never settles.")
print(f"{'step':>8} {'gap f - f* after 3,000 iterations':>34}")
for ratio in (30, 45, 47, 48, 50, 60):
    history = gradient_descent(logistic, w0, ratio / logistic.L, 3000)[1]
    print(f"{ratio:>6}/L {abs(history[-1] - f_star):>34.1e}")
```

```text
quadratic, L = 1000.0; steps in units of 1/L
method              predicted  measured
gradient descent        2.000     2.000
heavy ball              3.800     3.800
nesterov                1.357     1.357

logistic loss, gradient descent: 2 / L = 0.602 is safe from anywhere; 2 / (largest Hessian eigenvalue at the optimum) = 14.30 = 47.5/L
it does not blow up above the edge (the log loss grows only linearly): the iterate keeps jumping across the valley and never settles.
    step  gap f - f* after 3,000 iterations
    30/L                            6.9e-18
    45/L                            6.9e-18
    47/L                            6.9e-18
    48/L                            9.8e-05
    50/L                            5.7e-04
    60/L                            6.1e-03
```

![Gap after 3,000 iterations against step size for three methods on log scales: it falls as the step grows, reaches a floor, then jumps by many orders of magnitude at a sharp edge that matches the dashed formula lines.](images/step-size-cliff.svg)

*Too small a step is too slow to arrive, too large a step diverges, and the edge is where the formula says (figure script `m12_08_capstone_optimisers.py`).*

**Explain.** For the quadratic the three measured edges equal the formulas of section 10 to three digits: $2$, $3.8$ and $1.357$ in units of $1/L$. The logistic loss behaves differently in two ways. Its edge, 47.5 times $1/L$, is the formula $2/\lambda$ for the curvature at the minimum ($2/0.13985 = 14.30$), and it is 24 times the safe limit $2/L$. And it does not blow up above the edge: the log loss grows only linearly, so the iterate keeps jumping across the valley with a gap of 1e-4 to 6e-3 instead of exploding. A method that "did not diverge" has not necessarily converged.

### 5.3 A Sloppy Minimum

**Predict.** A common shortcut is to take $f^*$ from a long run of the simplest method. Score one Nesterov run against the exact $f^*$ and against $f^*$ taken from 300 gradient-descent steps. What changes?

```python
"""fstar.py: what a sloppy f* does to the table. The same Nesterov run is scored against the exact f* (Newton, gradient 1e-12) and against a value taken
from 300 gradient-descent steps, a common shortcut. Same run, same trajectory: only the yardstick changes."""
import numpy as np

from problem import LAM, MAX_ITER, TOL, load_data
from reference_solution import gradient_descent, iterations_to_tolerance, make_logistic, nesterov, optimum

X, y = load_data()
obj = make_logistic(X, y, LAM)
w0 = np.zeros(X.shape[1])
exact = optimum(obj, w0)[1]
rough = gradient_descent(obj, w0, 1 / obj.L, 300)[1][-1]
print(f"exact f* = {exact:.8f}; f after 300 steps of gradient descent = {rough:.8f}; the 'f*' is too high by {rough - exact:.2e}")
history = nesterov(obj, w0, 22.63 / obj.L, 400)[1]
for label, f_star in (("exact", exact), ("rough", rough)):
    k = iterations_to_tolerance(history, f_star)
    print(f"  f* {label:<6}: tolerance {TOL:g} reached at iteration {k}; the true gap then is {history[k] - exact:.2e}")
```

```text
exact f* = 0.05982947; f after 300 steps of gradient descent = 0.06721048; the 'f*' is too high by 7.38e-03
  f* exact : tolerance 1e-06 reached at iteration 112; the true gap then is 9.80e-07
  f* rough : tolerance 1e-06 reached at iteration 53; the true gap then is 7.25e-03
```

**Explain.** The trajectory is the same. Only the yardstick moved, and with it the reported iterations: 112 against 53, while the true gap at 53 iterations is 7.25e-3, about 7,000 times the tolerance claimed. A minimum that is too high makes every method look finished early. This is why the milestone M3 computes $f^*$ with Newton to a gradient of 1e-12 and why the rubric asks whether your stopping rule is on the gap.

### 5.4 What the Checks Say

Each mistake below was put into the reference solution alone and the checker run. The messages are the checker's own.

```text
M1: the ridge term is missing from the gradient
    FAIL: the logistic gradient does not match finite differences of f
M1: L taken without the factor 1/4
    FAIL: L should equal the largest eigenvalue of X'X/(4n) + lam: the Hessian at w = 0
M2: Nesterov takes its gradient at w, not at the look-ahead point
    FAIL: Nesterov must satisfy x_(k+1) = (1 + beta)(1 - step a) x_k - beta (1 - step a) x_(k-1)
M2: Adam without bias correction
    FAIL: with bias correction Adam's first step moves by exactly the step size, here 0.01; yours moved 0.031623
M3: Newton moves uphill (a plus sign)
    FAIL: Newton on a quadratic must land on the minimiser in one step
M4: the stability test runs only 50 iterations
    FAIL: the edge for gradient descent on a quadratic is 2/L, you found 2.028/L
M5: the tuned step is the one with the MOST iterations
    FAIL: logistic: the tuned step of gradient descent is slower than the untuned step 0.301
M5: every method is run at the same step, 1/L
    FAIL: logistic: tuning the step should at least halve the iterations that step 1/L needs (9,526)
```

The M4 case is instructive: a stability test that runs only 50 iterations reports an edge of $2.028/L$ instead of $2/L$, because a direction that grows by 2.8 per cent a step has not yet outgrown the decaying ones after 50 iterations. A divergence test needs a horizon long enough for the slowest instability.

---

## 6. Optional Challenges (Hands-on)

1. **L-BFGS by hand.** Write the two-loop recursion with $m = 10$ stored pairs and a backtracking line search, and compare your iteration count with the scipy cross-check at the bottom of the reference solution (26 iterations on the logistic loss, 96 on the quadratic).
2. **Change the conditioning.** Set `LAM` to 0.01 and then 0.0001 and rerun the table. The safe bound on the condition number is 333 and 33,205: which methods notice?
3. **Momentum parameter.** Sweep $\beta$ in 0.5, 0.9, 0.99 for momentum and Nesterov on the quadratic, with the step tuned for each. Does the best $\beta$ grow with $\kappa$? Compare with the choice $\beta = (\sqrt{\kappa} - 1)/(\sqrt{\kappa} + 1)$ of section 8.
4. **Noise.** Replace the full gradient with a mini-batch of 32 rows and rerun gradient descent, momentum and Adam at a constant step. What happens to the tolerance of 1e-6?
5. **A line search.** The independent exercise in Practice builds one.

---

## 7. A Reference Solution (Hands-on)

Open it after your own attempt. It passes all five checks and makes the decisions the assignment left open: a step grid in powers of $\sqrt{2}$ from $0.5/L$ to $64/L$, momentum and Nesterov with $\beta = 0.9$, Adam at its default decay rates, and a divergence test of 3,000 iterations.

<details>
<summary>reference_solution.py</summary>

```python
"""reference_solution.py: one possible solution of the capstone. Open it after your own attempt.
Needs numpy, scikit-learn and scipy (scipy only for the L-BFGS cross-check at the bottom). Run: python reference_solution.py  (about 20 seconds)."""
import time

import numpy as np

from problem import LAM, MAX_ITER, TOL, Objective, count_calls, load_data, quadratic_problem

STEPS = np.geomspace(0.5, 64.0, 15)       # first-order step sizes, in units of 1 / L (the grid contains 1)
ADAM_STEPS = np.geomspace(1e-3, 3.0, 15)  # Adam's step is a distance in parameter space, so it gets its own grid
EDGE_ITERATIONS = 3000                    # how long a run must stay under control to count as stable


# ---------------------------------------------------------------- M1: the two objectives
def make_logistic(X, y, lam):
    """Mean log loss of a logistic model plus lam/2 |w|^2. Stable sigmoid: 1/(1+e^-z) = (1 + tanh(z/2)) / 2, which never overflows."""
    n = len(y)

    def prob(w):
        return 0.5 * (1.0 + np.tanh(0.5 * (X @ w)))

    def f(w):
        z = X @ w
        return float(np.mean(np.logaddexp(0.0, z) - y * z) + lam / 2 * w @ w)

    def grad(w):
        return X.T @ (prob(w) - y) / n + lam * w

    def hess(w):
        p = prob(w)
        return (X.T * (p * (1 - p))) @ X / n + lam * np.eye(len(w))

    # p (1 - p) <= 1/4, so the Hessian never exceeds X'X / (4 n) + lam I: that largest eigenvalue is a safe L
    L = np.linalg.eigvalsh(X.T @ X / n)[-1] / 4 + lam
    return Objective(f, grad, hess, L)


def make_quadratic(A, b):
    """f(x) = 1/2 x'Ax - b'x, gradient Ax - b, Hessian A. L is the largest eigenvalue of A."""
    return Objective(lambda x: float(0.5 * x @ A @ x - b @ x), lambda x: A @ x - b, lambda x: A, float(np.linalg.eigvalsh(A)[-1]))


# ---------------------------------------------------------------- M2: four first-order methods; each returns (final point, f at every iterate)
def gradient_descent(obj, w0, step, n_iter, stop=None):
    w, history = w0.copy(), [obj.f(w0)]
    for _ in range(n_iter):
        if stop and stop(history[-1]):
            break
        w = w - step * obj.grad(w)
        history.append(obj.f(w))
    return w, np.array(history)


def momentum(obj, w0, step, n_iter, beta=0.9, stop=None):
    """Heavy ball: v <- beta v - step grad(w); w <- w + v."""
    w, v, history = w0.copy(), np.zeros_like(w0), [obj.f(w0)]
    for _ in range(n_iter):
        if stop and stop(history[-1]):
            break
        v = beta * v - step * obj.grad(w)
        w = w + v
        history.append(obj.f(w))
    return w, np.array(history)


def nesterov(obj, w0, step, n_iter, beta=0.9, stop=None):
    """Nesterov: look ahead to y = w + beta (w - w_previous), take the gradient there, step from y."""
    w, previous, history = w0.copy(), w0.copy(), [obj.f(w0)]
    for _ in range(n_iter):
        if stop and stop(history[-1]):
            break
        y = w + beta * (w - previous)
        previous, w = w, y - step * obj.grad(y)
        history.append(obj.f(w))
    return w, np.array(history)


def adam(obj, w0, step, n_iter, beta1=0.9, beta2=0.999, eps=1e-8, stop=None):
    """Adam with bias correction, on the full gradient (there is no mini-batch here)."""
    w, m, v, history = w0.copy(), np.zeros_like(w0), np.zeros_like(w0), [obj.f(w0)]
    for t in range(1, n_iter + 1):
        if stop and stop(history[-1]):
            break
        g = obj.grad(w)
        m = beta1 * m + (1 - beta1) * g
        v = beta2 * v + (1 - beta2) * g * g
        w = w - step * (m / (1 - beta1 ** t)) / (np.sqrt(v / (1 - beta2 ** t)) + eps)
        history.append(obj.f(w))
    return w, np.array(history)


# ---------------------------------------------------------------- M3: Newton, the optimum, and what "reached the tolerance" means
def newton(obj, w0, n_iter=50, grad_tol=1e-12, stop=None):
    """Newton's method: solve H d = g and move by -d. Stops when the gradient is tiny. Returns (point, f at every iterate)."""
    w, history = w0.copy(), [obj.f(w0)]
    for _ in range(n_iter):
        if stop and stop(history[-1]):
            break
        g = obj.grad(w)
        if np.linalg.norm(g) <= grad_tol:
            break
        w = w - np.linalg.solve(obj.hess(w), g)
        history.append(obj.f(w))
    return w, np.array(history)


def optimum(obj, w0):
    """The minimiser and the minimum value f*, found by Newton to a gradient of 1e-12."""
    w, history = newton(obj, w0)
    return w, float(history[-1])


def iterations_to_tolerance(history, f_star, tol=TOL):
    """The first iteration k with f(w_k) - f* <= tol, or None if the run never got there."""
    hit = np.nonzero(history - f_star <= tol)[0]
    return int(hit[0]) if len(hit) else None


# ---------------------------------------------------------------- M4: step sizes and the divergence edge
def stopper(f_star):
    """Stop a run when it has converged, or has blown up (not finite, or far above anything sensible)."""
    return lambda value: value - f_star <= TOL or not np.isfinite(value) or value > 1e8


def sweep(optimiser, obj, w0, f_star, steps, **kwargs):
    """Run the optimiser at every step; return one dict per step: the step, the iterations to tolerance (None if not reached) and the final gap."""
    rows = []
    for step in steps:
        _, history = optimiser(obj, w0, step, MAX_ITER, stop=stopper(f_star), **kwargs)
        rows.append({"step": float(step), "iterations": iterations_to_tolerance(history, f_star), "final_gap": float(history[-1] - f_star)})
    return rows


def diverges(optimiser, obj, w0, f_star, step, n_iter=EDGE_ITERATIONS, **kwargs):
    """True when, after n_iter iterations, the gap f - f* is larger than it was at the start (or is not a number)."""
    with np.errstate(all="ignore"):
        _, history = optimiser(obj, w0, step, n_iter, **kwargs)
    return bool(not np.isfinite(history[-1]) or history[-1] - f_star > history[0] - f_star)


def divergence_edge(optimiser, obj, w0, f_star, lo, hi, **kwargs):
    """Bisection: the largest step in [lo, hi] that does not diverge. lo must be stable and hi must diverge."""
    assert not diverges(optimiser, obj, w0, f_star, lo, **kwargs) and diverges(optimiser, obj, w0, f_star, hi, **kwargs)
    for _ in range(30):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if not diverges(optimiser, obj, w0, f_star, mid, **kwargs) else (lo, mid)
    return lo


# ---------------------------------------------------------------- M5: the comparison
def tuned(optimiser, obj, w0, f_star, steps, **kwargs):
    """The step on the grid that reaches the tolerance in the fewest iterations, or None if none does."""
    reached = [row for row in sweep(optimiser, obj, w0, f_star, steps, **kwargs) if row["iterations"] is not None]
    return min(reached, key=lambda row: row["iterations"])["step"] if reached else None


def comparison(obj, w0, f_star):
    """One row per method: the tuned step, the iterations to tolerance, the gradient and Hessian calls, and the seconds."""
    rows = []
    for name, optimiser, steps in (("gradient descent", gradient_descent, STEPS / obj.L), ("momentum", momentum, STEPS / obj.L),
                                   ("nesterov", nesterov, STEPS / obj.L), ("adam", adam, ADAM_STEPS), ("newton", newton, [None])):
        step = tuned(optimiser, obj, w0, f_star, steps) if name != "newton" else None
        counted, counts = count_calls(obj)
        start = time.perf_counter()
        if name == "newton":
            _, history = newton(counted, w0, stop=stopper(f_star))
        else:
            _, history = optimiser(counted, w0, step, MAX_ITER, stop=stopper(f_star))
        seconds = time.perf_counter() - start
        rows.append({"method": name, "step": step, "iterations": iterations_to_tolerance(history, f_star), "gradient_calls": counts["grad"],
                     "hessian_calls": counts["hess"], "seconds": seconds})
    return rows


def lbfgs_cross_check(obj, w0, f_star):
    """scipy's L-BFGS-B on the same objective (allowed here only): iterations until f - f* <= TOL, and the gap in the minimum it finds."""
    from scipy.optimize import minimize
    values = []
    result = minimize(obj.f, w0, jac=obj.grad, method="L-BFGS-B", callback=lambda xk: values.append(obj.f(xk)),
                      options={"maxiter": 500, "ftol": 0.0, "gtol": 1e-12})
    return iterations_to_tolerance(np.array([obj.f(w0)] + values), f_star), float(result.fun - f_star)


def main():
    X, y = load_data()
    A, b = quadratic_problem()
    problems = {"logistic regression": (make_logistic(X, y, LAM), np.zeros(X.shape[1])), "quadratic, kappa 1000": (make_quadratic(A, b), np.zeros(len(b)))}
    for name, (obj, w0) in problems.items():
        w_star, f_star = optimum(obj, w0)
        print(f"\n{name}: L = {obj.L:.4f}, f* = {f_star:.8f}, gradient norm at the optimum {np.linalg.norm(obj.grad(w_star)):.1e}")
        print(f"{'method':<18} {'step':>10} {'iterations':>11} {'gradients':>10} {'Hessians':>9} {'ms':>7}")
        for row in comparison(obj, w0, f_star):
            step = "-" if row["step"] is None else (f"{row['step']:.3g}" if row["method"] == "adam" else f"{row['step'] * obj.L:.2f}/L")
            iterations = "not reached" if row["iterations"] is None else f"{row['iterations']:,}"
            print(f"{row['method']:<18} {step:>10} {iterations:>11} {row['gradient_calls']:>10,} {row['hessian_calls']:>9} {1000 * row['seconds']:>7.1f}")
        lbfgs_iterations, gap = lbfgs_cross_check(obj, w0, f_star)
        print(f"scipy L-BFGS-B (cross-check, not a deliverable): {lbfgs_iterations} iterations, minimum within {gap:.1e} of f*")


if __name__ == "__main__":
    main()
```

</details>

Its output (the milliseconds column is from one run on one laptop and will differ on yours; nothing in the checks reads it):

```text

logistic regression: L = 3.3214, f* = 0.05982947, gradient norm at the optimum 2.0e-17
method                   step  iterations  gradients  Hessians      ms
gradient descent      45.25/L         210        210         0     9.0
momentum              32.00/L         150        150         0     4.0
nesterov              22.63/L         112        112         0     3.1
adam                    0.956         152        152         0     7.4
newton                      -           8          8         8     3.8
scipy L-BFGS-B (cross-check, not a deliverable): 26 iterations, minimum within 2.8e-17 of f*

quadratic, kappa 1000: L = 1000.0000, f* = -600.48077611, gradient norm at the optimum 2.1e-13
method                   step  iterations  gradients  Hessians      ms
gradient descent       1.41/L       3,293      3,293         0    28.4
momentum               2.83/L         184        184         0     1.4
nesterov               1.00/L         432        432         0     3.3
adam                    0.305         208        208         0     1.8
newton                      -           1          1         1     0.1
scipy L-BFGS-B (cross-check, not a deliverable): 96 iterations, minimum within 2.0e-12 of f*
```

And the five checks on it:

```text
PASS  M1 the two objectives
PASS  M2 four first-order methods
PASS  M3 Newton and the optimum
PASS  M4 step sizes and the divergence edge
PASS  M5 the comparison table
```

![Two panels of gap against iteration on log scales. In both, Newton reaches the tolerance first, within 8 and 1 iterations. Momentum, Nesterov and Adam take a few hundred iterations. Gradient descent takes 210 on the logistic loss and 3,293 on the quadratic.](images/convergence-curves.svg)

*The five methods at their best step on the grid, on both objectives (figure script `m12_08_capstone_optimisers.py`).*

### Reading This Run Honestly

- **The tuned steps come from an oracle.** The sweep knows $f^*$, so it can pick the best step. In real training you do not, so these counts are the best case for the first-order methods. A line search (Practice, independent exercise) is one way to approach them without knowing $L$.
- **The best gradient-descent step on the logistic loss is 45.25 times $1/L$**, close to the edge of 47.5 of section 5.2. The method that needs only $1/L$ to be safe is 45 times slower than the one that has been tuned to the local curvature (9,526 against 210 iterations).
- **On the logistic loss the three momentum-type methods (112 to 152 iterations) are inside the resolution of the grid**, whose neighbouring steps differ by a factor of 1.41. One data set and one grid do not rank them. The solid facts are: Newton is far ahead in iterations, and gradient descent at its best is within a factor of two of the others here, though 8 to 18 times behind them on the quadratic.
- **Nesterov with $\beta = 0.9$ was slower than heavy ball with $\beta = 0.9$ on the quadratic** (432 against 184). That is a statement about a fixed $\beta$ and this grid, not about the methods: with $\beta$ chosen from the condition number (section 8), Nesterov needs 242.
- **Among the first-order methods Adam was never the best and never the worst.** It was run on the full gradient, where its per-coordinate scaling has nothing to average. These numbers say nothing about mini-batch training.
- **Time.** At 31 unknowns every iteration costs microseconds, so the seconds are small and noisy. The counts of gradient and Hessian calls are what carry over to other sizes (section 9).

A recommendation that fits this table, as an example of the form: *For the nightly fit, with 31 columns and 569 rows, use Newton's method: 8 iterations and 8 Hessian solves against 210 gradient steps for tuned gradient descent. Newton's cost per step grows with the cube of the number of columns, so revisit this when the table has thousands of columns; L-BFGS reached the same minimum in 26 iterations without forming a Hessian.* Your own `notes.md` should say the same kind of thing about your own numbers.

---

## 8. Why the Counts Differ: Conditioning (Hands-on)

**Predict.** On quadratics with the same 20 unknowns and eigenvalues from 1 to $\kappa$, how do the iterations of gradient descent, of Nesterov and of Newton grow when $\kappa$ goes up by a factor of ten?

```python
"""kappa_scan.py: iterations to f - f* <= 1e-6 as the condition number grows, on quadratics with 20 unknowns whose eigenvalues run from 1 to kappa.
Gradient descent uses step 1/L. Nesterov uses step 1/L and beta = (sqrt(kappa) - 1) / (sqrt(kappa) + 1). Newton takes no parameter."""
import numpy as np

from problem import MAX_ITER, quadratic_problem
from reference_solution import gradient_descent, iterations_to_tolerance, make_quadratic, nesterov, newton, optimum, stopper

print(f"{'kappa':>8} {'gradient descent':>17} {'nesterov':>9} {'newton':>7} {'GD / Nesterov':>14} {'sqrt(kappa)':>12}")
for kappa in (10, 100, 1_000, 10_000):
    A, b = quadratic_problem(kappa=float(kappa))
    obj, w0 = make_quadratic(A, b), np.zeros(len(b))
    f_star = optimum(obj, w0)[1]
    beta = (np.sqrt(kappa) - 1) / (np.sqrt(kappa) + 1)
    count = lambda history: iterations_to_tolerance(history, f_star)
    gd = count(gradient_descent(obj, w0, 1 / obj.L, MAX_ITER * 5, stop=stopper(f_star))[1])
    nag = count(nesterov(obj, w0, 1 / obj.L, MAX_ITER, beta=beta, stop=stopper(f_star))[1])
    nt = count(newton(obj, w0, stop=stopper(f_star))[1])
    print(f"{kappa:>8,} {gd:>17,} {nag:>9,} {nt:>7} {gd / nag:>14.1f} {np.sqrt(kappa):>12.1f}")
```

```text
   kappa  gradient descent  nesterov  newton  GD / Nesterov  sqrt(kappa)
      10                55        21       1            2.6          3.2
     100               486        70       1            6.9         10.0
   1,000             4,658       242       1           19.2         31.6
  10,000            46,503       827       1           56.2        100.0
```

![Iterations against the condition number on log scales: gradient descent rises along a line of slope 1, Nesterov along a line of slope one half, Newton stays at one.](images/condition-number-scan.svg)

*Each tenfold increase in $\kappa$ multiplies gradient descent's iterations by about ten and Nesterov's by about three (figure script `m12_08_capstone_optimisers.py`).*

**Explain.** Gradient descent at step $1/L$ shrinks the slowest direction by $1 - 1/\kappa$ per step, so it needs a number of steps proportional to $\kappa$: 55, 486, 4,658 and 46,503 for $\kappa$ = 10, 100, 1,000 and 10,000, a factor of 8.8 to 10.0 per decade. Nesterov with the momentum $\beta = (\sqrt{\kappa} - 1)/(\sqrt{\kappa} + 1)$ needs a number proportional to $\sqrt{\kappa}$: 21, 70, 242 and 827, a factor of 3.3 to 3.5 per decade against $\sqrt{10} = 3.16$. Newton rescales every direction by its own curvature, so $\kappa$ does not appear. On the logistic loss the same law is at work: the safe bound on $\kappa$ is 3,321 but the curvature near the minimum gives 140, which is why a step tuned to the local curvature beats the safe step by a factor of 45.

### What One Iteration Costs

Newton's advantage in iterations comes at a price per iteration. A gradient of the logistic loss is two matrix-vector products with the $n \times d$ matrix $X$, about $2nd$ multiply-adds. A Newton step forms $X^\top S X$ ($nd^2$) and solves a $d \times d$ system ($d^3/3$). This is an engineering estimate: the constants are rough, the growth is the point.

```python
"""cost_per_iteration.py: what one iteration costs, counted in multiply-adds (an engineering estimate: constants are rough, the growth is what matters).
Logistic regression with n rows and d columns. A gradient is two matrix-vector products with X: 2 n d. A Newton step forms X' S X (n d^2) and solves a
d x d system (d^3 / 3, a Cholesky factorisation). The Hessian needs 8 d^2 bytes of float64. Standard library only."""
cases = ((569, 31), (100_000, 1_000), (1_000_000, 100_000))
print(f"{'n':>10} {'d':>9} {'gradient':>12} {'Newton step':>12} {'ratio':>10} {'Hessian memory':>15}")
for n, d in cases:
    gradient, newton_step = 2 * n * d, n * d * d + d ** 3 / 3
    memory = 8 * d * d
    unit, size = ("KB", memory / 1e3) if memory < 1e6 else (("MB", memory / 1e6) if memory < 1e9 else ("GB", memory / 1e9))
    print(f"{n:>10,} {d:>9,} {gradient:>12.2e} {newton_step:>12.2e} {newton_step / gradient:>10,.0f} {size:>12,.1f} {unit}")
print("Newton wins on iterations (8 against 210 on the breast-cancer loss) and loses on cost per iteration once d is large.")
```

```text
         n         d     gradient  Newton step      ratio  Hessian memory
       569        31     3.53e+04     5.57e+05         16          7.7 KB
   100,000     1,000     2.00e+08     1.00e+11        502          8.0 MB
 1,000,000   100,000     2.00e+11     1.03e+16     51,667         80.0 GB
Newton wins on iterations (8 against 210 on the breast-cancer loss) and loses on cost per iteration once d is large.
```

At 569 rows and 31 columns a Newton step costs 16 gradients, and Newton wins easily. At a million rows and a hundred thousand columns it costs 51,667 gradients and its Hessian alone is 80 GB. L-BFGS sits between: it uses only gradients, a few vectors of history and a small correction.

---

## 9. Common Mistakes and How to Fix Them (Hands-on)

**1. Comparing at one step size.** Gradient descent at $1/L$ needed 9,526 iterations and 210 tuned (section 5.1). Fix: tune every first-order method on the same grid and report the step.

**2. A tolerance on the gradient norm.** A small gradient does not mean a small gap when the smallest curvature is small (section 11). Fix: measure $f - f^*$ with an $f^*$ you computed exactly.

**3. A sloppy $f^*$.** An $f^*$ 7.4e-3 too high made a method look finished 59 iterations early (section 5.3). Fix: Newton to a gradient of 1e-12, or scipy as a cross-check.

**4. A divergence test that is too short.** 50 iterations put the edge at $2.028/L$ (section 5.4). Fix: run for as long as the slowest instability needs, 3,000 iterations here, and confirm with a step 1% either side of the edge.

**5. Reading "did not blow up" as "converged".** On the logistic loss the iterate stays bounded above the edge and keeps jumping (section 5.2). Fix: look at the gap after the run, not at whether it is finite.

**6. Using $\beta$ as if more were better.** On the valley of section 2 a heavy ball with $\beta = 0.8$ needed 55 steps where $\beta = 0.5$ needed 19 (practice question 3). Fix: tune $\beta$ with the step, or take it from the condition number.

**7. Ranking Adam from a full-batch run.** Adam is built for noisy gradients and mini-batches; this capstone has neither. Fix: say what was measured, and re-run with batches before generalising.

**8. Counting only iterations.** A Newton iteration cost 16 gradients on 31 columns and 51,667 on 100,000 (section 8). Fix: report gradient and Hessian calls, or work in multiply-adds, next to the iterations.

---

## Practice (Hands-on, then Advanced)

Nine exercises, then interview questions. The advanced practice at the end needs sections 10 and 11. Try each exercise before you open its answer.

**Conceptual**

<details><summary><strong>1. Why is the tolerance in this capstone on $f - f^*$ and not on the size of the gradient?</strong></summary>

A small gradient says the point is flat, not that it is near the minimum: for a $\mu$-strongly convex function, $f(w) - f^* \le \lVert\nabla f(w)\rVert^2 / (2\mu)$ (section 11). Here $\mu$ is as small as $\lambda = 0.001$ on the logistic loss and 1 on the quadratic, so a gradient of 1e-3 allows a gap of up to $5 \times 10^{-4}$ on the logistic loss. The gap is what the model's quality depends on, and with an exact $f^*$ it is cheap to measure.

</details>

<details><summary><strong>2. Newton's method needed one step on the quadratic and eight on the logistic loss. Does that make it the best optimiser?</strong></summary>

No. It needed few iterations, but each costs a Hessian and a linear solve: 16 gradients at 31 columns and 51,667 at 100,000 (section 8), plus $8d^2$ bytes for the Hessian. On the quadratic the Hessian is constant, so one exact step is the whole job. On a loss that is not quadratic far from the minimum a plain Newton step can also overshoot; it worked here, and the lesson did not test where it stops working.

</details>

<details><summary><strong>3. On the valley of section 2 with step 0.1, a heavy ball with $\beta = 0.5$ took 19 steps and with $\beta = 0.8$ took 55. Why does more momentum slow it down?</strong></summary>

Along the gentle direction (curvature 1, so $s\lambda = 0.1$) the recurrence has complex roots, and when the roots are complex each step shrinks the error by $\sqrt{\beta}$: 0.707, 0.894 and 0.949 for $\beta$ = 0.5, 0.8 and 0.9 (the program in the answer to question 5 prints them). At $\beta = 0$ the gentle direction has the single root 0.900, which is why 63 steps are needed; a little momentum turns it into a complex pair of size $\sqrt{\beta}$, which is smaller; but the size grows with $\beta$, so past a point more momentum only makes the error ring for longer. The by-hand table shows 112 steps at $\beta = 0.9$.

</details>

**Numerical**

<details><summary><strong>4. A quadratic has curvatures 2 and 50. Find the stability limit of gradient descent, the best step, and how many steps it takes to cut the error by a factor of 1,000.</strong></summary>

The limit is $2/50 = 0.04$. The best step is $2/(2 + 50) = 0.03846$ with a factor of $48/52 = 0.9231$ per step, so $0.9231^k \le 10^{-3}$ needs $k = 87$. The program after the next question prints them.

</details>

<details><summary><strong>5. For the same largest curvature 50 and $\beta = 0.8$, find the stability limit of heavy ball and of Nesterov.</strong></summary>

Heavy ball: $2(1 + 0.8)/50 = 0.0720$. Nesterov: $(2 + 1.6)/((1 + 1.6) \cdot 50) = 0.0277$. Gradient descent's 0.0400 lies between them. Momentum allows a bigger step; Nesterov, in this form, allows a smaller one.

```python
"""practice_numbers.py: the arithmetic behind the numerical and conceptual practice questions. Standard library only, so it runs in the page."""
import cmath

# Numerical 1: a quadratic with second derivatives (eigenvalues) 2 and 50. Gradient descent multiplies the error along each direction by 1 - step * lambda.
lo, hi = 2.0, 50.0
limit = 2 / hi
best = 2 / (lo + hi)
factor = (hi - lo) / (hi + lo)
errors = 1.0
steps = 0
while errors > 1e-3:
    errors *= factor
    steps += 1
print(f"limit 2/{hi:g} = {limit:.4f}; best step 2/({lo:g}+{hi:g}) = {best:.5f} with factor {factor:.4f} per step; error down by 1000 after {steps} steps")

# Numerical 2: the stability limits of the three methods for the same largest eigenvalue 50 and beta = 0.8.
beta = 0.8
print(f"beta = {beta}: gradient descent {2 / hi:.4f}, heavy ball {2 * (1 + beta) / hi:.4f}, Nesterov {(2 + 2 * beta) / ((1 + 2 * beta) * hi):.4f}")

# Conceptual: why more momentum is slower at step 0.1 on the direction with curvature 1. Roots of z^2 - (1 + beta - step*lambda) z + beta = 0.
print("heavy ball, step 0.1, curvature 1: size of the roots of the error recurrence")
for beta in (0.0, 0.5, 0.8, 0.9):
    p = 1 + beta - 0.1 * 1.0
    root = (p + cmath.sqrt(p * p - 4 * beta)) / 2
    other = (p - cmath.sqrt(p * p - 4 * beta)) / 2
    print(f"  beta {beta}: |root| = {abs(root):.3f} and {abs(other):.3f}; sqrt(beta) = {beta ** 0.5:.3f}")
```

```text
limit 2/50 = 0.0400; best step 2/(2+50) = 0.03846 with factor 0.9231 per step; error down by 1000 after 87 steps
beta = 0.8: gradient descent 0.0400, heavy ball 0.0720, Nesterov 0.0277
heavy ball, step 0.1, curvature 1: size of the roots of the error recurrence
  beta 0.0: |root| = 0.900 and 0.000; sqrt(beta) = 0.000
  beta 0.5: |root| = 0.707 and 0.707; sqrt(beta) = 0.707
  beta 0.8: |root| = 0.894 and 0.894; sqrt(beta) = 0.894
  beta 0.9: |root| = 0.949 and 0.949; sqrt(beta) = 0.949
```

</details>

**Implementation and debugging**

**6.** This momentum method should need 19 steps with $\beta = 0.5$ (question 3). It needs 63, the same as no momentum. Find the bug.

```python
"""debug_momentum.py: a momentum method that is supposed to beat plain gradient descent on f(x, y) = (x^2 + 10 y^2) / 2 from (1, 1). Standard library only.
Step 0.1, beta 0.5: the working method needs 19 steps to reach f <= 1e-6 (page: by-hand section). This one needs 63, the same as no momentum at all."""


def f(x, y):
    return (x * x + 10 * y * y) / 2


def momentum(step, beta, limit=300):
    x = y = 1.0
    for k in range(1, limit + 1):
        vx = vy = 0.0
        vx, vy = beta * vx - step * x, beta * vy - step * 10 * y
        x, y = x + vx, y + vy
        if f(x, y) <= 1e-6:
            return k
    return None


print("steps with beta 0.5:", momentum(0.1, 0.5), " steps with beta 0.0:", momentum(0.1, 0.0))
```

```text
steps with beta 0.5: 63  steps with beta 0.0: 63
```

<details><summary>Solution</summary>

The velocity `vx, vy` is set to zero at the top of every iteration, so `beta * vx` is always zero and the method is plain gradient descent. The velocity has to be created once, before the loop, and carried from step to step.

```python
"""debug_momentum_fixed.py: the velocity is set to zero inside the loop, so beta multiplies nothing. It must live outside the loop. Standard library only."""


def f(x, y):
    return (x * x + 10 * y * y) / 2


def momentum(step, beta, limit=300):
    x = y = 1.0
    vx = vy = 0.0                      # the velocity is created once, before the loop
    for k in range(1, limit + 1):
        vx, vy = beta * vx - step * x, beta * vy - step * 10 * y
        x, y = x + vx, y + vy
        if f(x, y) <= 1e-6:
            return k
    return None


print("steps with beta 0.5:", momentum(0.1, 0.5), " steps with beta 0.0:", momentum(0.1, 0.0))
```

```text
steps with beta 0.5: 19  steps with beta 0.0: 63
```

</details>

**7.** This Adam update should move by exactly the step size, 0.01, on its first iteration. It moves 0.000316. Find the bug.

```python
"""debug_adam.py: one Adam update in one dimension at the very first step, where the gradient is 2.0 and the step size is 0.01. Standard library only.
With bias correction the first move should be 0.01 in size (Adam's first step is the step size times the sign of the gradient). This one moves far less."""
beta1, beta2, eps, step = 0.9, 0.999, 1e-8, 0.01
g, t = 2.0, 1
m = (1 - beta1) * g
v = (1 - beta2) * g * g
m_hat = m / (1 - beta1 ** t)
move = step * m_hat / (v ** 0.5 / (1 - beta2 ** t) + eps)
print(f"first move: {move:.6f}   expected: {step:.6f}")
```

```text
first move: 0.000316   expected: 0.010000
```

<details><summary>Solution</summary>

The bias correction of the second moment is applied outside the square root: `v ** 0.5 / (1 - beta2 ** t)`. At $t = 1$ that divides by 0.001 instead of by $\sqrt{0.001}$, a factor of about 31.6, and the move shrinks by that factor. The correction belongs inside: $\sqrt{v/(1 - \beta_2^t)}$. Milestone M2 catches this because the first step must have size exactly the step.

```python
"""debug_adam_fixed.py: the bias correction belongs inside the square root: sqrt(v / (1 - beta2^t)), not sqrt(v) / (1 - beta2^t). Standard library only."""
beta1, beta2, eps, step = 0.9, 0.999, 1e-8, 0.01
g, t = 2.0, 1
m = (1 - beta1) * g
v = (1 - beta2) * g * g
m_hat = m / (1 - beta1 ** t)
v_hat = v / (1 - beta2 ** t)
move = step * m_hat / (v_hat ** 0.5 + eps)
print(f"first move: {move:.6f}   expected: {step:.6f}")
```

```text
first move: 0.010000   expected: 0.010000
```

</details>

**A decision**

<details><summary><strong>8. A teammate wants to refit a ridge-logistic model nightly on 5,000,000 rows and 2,000 columns with Newton's method, "because it took 8 iterations on the breast-cancer data". What do you say?</strong></summary>

Count the cost per iteration, and say what is assumed. If the iteration counts of this lesson carried over (Newton 8, L-BFGS 26, tuned gradient descent 210, which is the weak assumption), the arithmetic below puts Newton at about $1.6 \times 10^{14}$ multiply-adds, gradient descent at $4.2 \times 10^{12}$ and L-BFGS at $5.2 \times 10^{11}$: a Newton step costs 1,000 gradients here. The Hessian itself would be 32 MB, so memory is not the obstacle; time is. Recommend L-BFGS, measure it on a sample of the real table first, and keep Newton for the case where $d$ is in the hundreds. This is an engineering estimate, not a measurement on that table.

```python
"""practice_decision.py: should a nightly job with 5,000,000 rows and 2,000 columns use Newton because it took 8 iterations on 569 rows? An engineering estimate.
Assumptions (the weak part): the iteration counts measured in this lesson carry over: Newton 8, L-BFGS 26, gradient descent with a tuned step 210. Cost counted in multiply-adds:
a gradient is 2 n d; a Newton step is n d^2 + d^3 / 3; an L-BFGS iteration is a gradient plus about 4 m d with m = 10 stored pairs (small next to the gradient). Standard library only."""
n, d, m = 5_000_000, 2_000, 10
gradient = 2 * n * d
newton_step = n * d * d + d ** 3 / 3
costs = {"Newton": 8 * newton_step, "L-BFGS": 26 * (gradient + 4 * m * d), "gradient descent": 210 * gradient}
for name, cost in costs.items():
    print(f"{name:<17} {cost:>10.2e} multiply-adds")
print(f"one Newton step costs {newton_step / gradient:,.0f} gradients; the Hessian alone is {8 * d * d / 1e6:,.0f} MB")
```

```text
Newton              1.60e+14 multiply-adds
L-BFGS              5.20e+11 multiply-adds
gradient descent    4.20e+12 multiply-adds
one Newton step costs 1,000 gradients; the Hessian alone is 32 MB
```

</details>

**An independent exercise**

<details><summary><strong>9. Add a backtracking line search to gradient descent so that nobody has to know $L$ or sweep the step. Compare it with the tuned fixed step on both objectives, counting iterations, gradients and loss evaluations.</strong></summary>

Each iteration starts from a trial step and halves it until the loss has fallen by at least a small fraction of what the gradient promises ($f(w - tg) \le f(w) - c\,t\lVert g\rVert^2$, the Armijo condition). Starting from $1/L$ the search never accepts anything larger, so it behaves like the safe fixed step: 9,526 iterations on the logistic loss. Starting from a large trial, $64/L$, it finds large steps by itself and beats the tuned fixed step (168 against 210 iterations on the logistic loss, 2,144 against 3,293 on the quadratic) at the price of extra loss evaluations: 12,796 on the quadratic for 2,144 iterations, about six per iteration. Neither needs the oracle $f^*$, which is the point.

```python
"""practice_backtracking.py: gradient descent with a backtracking (Armijo) line search, so that nobody has to know L or sweep the step.
Each iteration starts from a trial step and halves it until f(w - t g) <= f(w) - c t |g|^2 (the loss must fall by a fixed fraction of what the gradient promises).
Compared with the tuned fixed step of the reference solution on both objectives."""
import numpy as np

from problem import LAM, MAX_ITER, TOL, load_data, quadratic_problem
from reference_solution import (gradient_descent, iterations_to_tolerance, make_logistic, make_quadratic, optimum, stopper, tuned, STEPS)


def backtracking(obj, w0, trial, n_iter, stop=None, c=1e-4, shrink=0.5):
    """Returns (w, history of f, number of times f was evaluated, number of gradients)."""
    w, history, f_calls, g_calls = w0.copy(), [obj.f(w0)], 1, 0
    for _ in range(n_iter):
        if stop and stop(history[-1]):
            break
        g = obj.grad(w)
        g_calls += 1
        t = trial
        while True:
            f_new = obj.f(w - t * g)
            f_calls += 1
            if f_new <= history[-1] - c * t * (g @ g) or t < 1e-12:
                break
            t *= shrink
        w = w - t * g
        history.append(f_new)
    return w, np.array(history), f_calls, g_calls


X, y = load_data()
A, b = quadratic_problem()
print(f"{'objective':<10} {'method':<26} {'iterations':>11} {'gradients':>10} {'loss evaluations':>17}")
for name, obj, w0 in (("logistic", make_logistic(X, y, LAM), np.zeros(X.shape[1])), ("quadratic", make_quadratic(A, b), np.zeros(len(b)))):
    f_star = optimum(obj, w0)[1]
    step = tuned(gradient_descent, obj, w0, f_star, STEPS / obj.L)
    history = gradient_descent(obj, w0, step, MAX_ITER, stop=stopper(f_star))[1]
    k = iterations_to_tolerance(history, f_star)
    print(f"{name:<10} {'fixed, tuned (' + format(step * obj.L, '.2f') + '/L)':<26} {k:>11,} {k:>10,} {k + 1:>17,}")
    for trial in (1 / obj.L, 64 / obj.L):
        _, history, f_calls, g_calls = backtracking(obj, w0, trial, MAX_ITER, stop=stopper(f_star))
        print(f"{name:<10} {'backtracking from ' + format(trial * obj.L, '.0f') + '/L':<26} {iterations_to_tolerance(history, f_star):>11,} {g_calls:>10,} {f_calls:>17,}")
```

```text
objective  method                      iterations  gradients  loss evaluations
logistic   fixed, tuned (45.25/L)             210        210               211
logistic   backtracking from 1/L            9,526      9,526             9,527
logistic   backtracking from 64/L             168        168               220
quadratic  fixed, tuned (1.41/L)            3,293      3,293             3,294
quadratic  backtracking from 1/L            4,658      4,658             4,659
quadratic  backtracking from 64/L           2,144      2,144            12,796
```

</details>

### Interview questions

**Beginner**

<details><summary><strong>10. What does the condition number tell you about gradient descent?</strong></summary>

It is the ratio of the largest to the smallest curvature, and gradient descent at a safe step needs a number of iterations proportional to it. Section 8 measured 55 iterations at $\kappa = 10$ and 46,503 at $\kappa = 10{,}000$, about a tenfold increase per tenfold increase of $\kappa$.

</details>

<details><summary><strong>11. Why can you not just choose a big learning rate?</strong></summary>

Above $2/\lambda_{\max}$ the error along the steepest direction grows at every step. On the quadratic the measured edge matched the formula to three digits (section 5.2). On a real loss the limit depends on where you are, so a rate that is fine near the minimum can fail at the start; the safe rule $2/L$ is much more cautious than the rate that works near the optimum (0.60 against 14.30 here).

</details>

<details><summary><strong>12. What does momentum do?</strong></summary>

It keeps a velocity, an average of past gradients. Across a narrow valley the gradient flips sign and the average cancels; along the valley it points the same way and accumulates. On the quadratic with $\kappa = 1000$ it cut the iterations from 3,293 to 184.

</details>

**Intermediate**

<details><summary><strong>13. Why compare optimisers on a tuned step and not on the library default?</strong></summary>

Because the step size dominates: at one untuned step gradient descent was ten times behind Nesterov on the logistic loss, and tuned it was under two times (section 5.1). The caveat is that tuning by oracle is the best case; say so, and check that a method's best step is not at the end of the grid.

</details>

<details><summary><strong>14. When would you pick L-BFGS over Newton or over Adam?</strong></summary>

When the loss is smooth and deterministic (full batch), the number of parameters is too large for a Hessian but gradients are cheap: L-BFGS needed 26 iterations on the logistic loss with only gradients. For noisy mini-batch gradients, Adam or momentum SGD is the usual choice, but this capstone did not measure that.

</details>

<details><summary><strong>15. Why is a fixed $\beta = 0.9$ not "the" Nesterov?</strong></summary>

For a strongly convex problem the best constant momentum depends on the condition number, $(\sqrt{\kappa} - 1)/(\sqrt{\kappa} + 1)$, which is 0.939 at $\kappa = 1000$. With $\beta = 0.9$ Nesterov needed 432 iterations; with that value 242 (section 8).

</details>

### Advanced practice

<details><summary><strong>16. Show that heavy ball is stable exactly when $0 < s\lambda < 2(1 + \beta)$, and that Nesterov is stable exactly when $0 < s\lambda < (2 + 2\beta)/(1 + 2\beta)$.</strong></summary>

See section 10: the error along one direction obeys a second-order recurrence with characteristic polynomial $z^2 + pz + q$, and it is stable exactly when $|q| < 1$ and $|p| < 1 + q$. Heavy ball has $p = -(1 + \beta - s\lambda)$ and $q = \beta$; Nesterov has $p = -(1 + \beta)(1 - s\lambda)$ and $q = \beta(1 - s\lambda)$. The bisection of section 5.2 reproduced both to three digits.

</details>

<details><summary><strong>17. Prove $f(w) - f^* \le \lVert\nabla f(w)\rVert^2/(2\mu)$ for a $\mu$-strongly convex $f$, and say what it implies for a stopping rule.</strong></summary>

See section 11. It implies that stopping when $\lVert\nabla f\rVert \le \varepsilon$ guarantees a gap of at most $\varepsilon^2/(2\mu)$: with $\mu = 10^{-3}$, a gradient tolerance of 1e-3 guarantees only a gap of $5 \times 10^{-4}$, so to guarantee 1e-6 you need a gradient below $\sqrt{2\mu \cdot 10^{-6}} = 4.5 \times 10^{-5}$.

</details>

<details><summary><strong>18. Gradient descent on the logistic loss reached its tolerance at a step 45 times the safe step. Why does this not contradict the theory that says $1/L$ or $2/L$?</strong></summary>

The theory with $L$ guarantees descent from every starting point and uses the largest curvature the loss can have anywhere. The curvature at the starting point $w = 0$ is the largest (3.32); near the minimum it is 0.14. A step far above $2/L$ can overshoot early and still work, because after a few iterations only the small curvature matters. It is not guaranteed: one step later in the grid (64/L) the run did not settle. The guarantee is conservative, and the measured edge ($2/\lambda_{\max}$ at the minimum) is a local fact.

</details>

---

## 10. Where the Stability Limits Come From (Advanced)

On a quadratic the Hessian does not change, so along each eigenvector the error $e_k$ obeys a simple recurrence with $\lambda$ the eigenvalue.

- **Gradient descent:** $e_{k+1} = (1 - s\lambda)\,e_k$. It shrinks iff $|1 - s\lambda| < 1$, that is $0 < s\lambda < 2$. The step that minimises the worst factor over $[\mu, L]$ is $2/(L + \mu)$, with factor $(\kappa - 1)/(\kappa + 1)$.
- **Heavy ball:** $e_{k+1} = (1 + \beta - s\lambda)\,e_k - \beta\,e_{k-1}$. A recurrence $e_{k+1} = -p\,e_k - q\,e_{k-1}$ has characteristic polynomial $z^2 + pz + q$, whose roots are both inside the unit circle exactly when $|q| < 1$ and $|p| < 1 + q$. Here $p = -(1 + \beta - s\lambda)$ and $q = \beta$, so the condition is $|1 + \beta - s\lambda| < 1 + \beta$, that is $0 < s\lambda < 2(1 + \beta)$.
- **Nesterov** (the form of the reference solution): with $c = 1 - s\lambda$, $e_{k+1} = (1 + \beta)c\,e_k - \beta c\,e_{k-1}$. Then $p = -(1 + \beta)c$ and $q = \beta c$. For $c > 0$ the condition is $c < 1$, always true for $s\lambda > 0$. For $c < 0$ it is $-(1 + \beta)c < 1 + \beta c$, that is $c > -1/(1 + 2\beta)$, so $s\lambda < 1 + 1/(1 + 2\beta) = (2 + 2\beta)/(1 + 2\beta)$.

| Method | Stable for | In units of $1/L$ for $\beta = 0.9$ | Measured |
|---|---|---:|---:|
| Gradient descent | $s\lambda_{\max} < 2$ | 2 | 2.000 |
| Heavy ball | $s\lambda_{\max} < 2(1 + \beta)$ | 3.8 | 3.800 |
| Nesterov | $s\lambda_{\max} < (2 + 2\beta)/(1 + 2\beta)$ | 1.357 | 1.357 |

The limit is set by the largest eigenvalue, because the largest curvature is the first to be overshot. Adam has no such limit in this form: each coordinate moves by about the step size whatever the gradient's size, so its step is a distance, not a multiple of $1/L$.

---

## 11. Why a Small Gradient Is Not a Small Gap (Advanced)

If $f$ is $\mu$-strongly convex then for every $w$ and $v$: $f(v) \ge f(w) + \nabla f(w)^\top (v - w) + \frac{\mu}{2}\lVert v - w\rVert^2$. The right-hand side is smallest over $v$ at $v = w - \nabla f(w)/\mu$, where it equals $f(w) - \lVert\nabla f(w)\rVert^2/(2\mu)$. Putting $v = w^*$ gives $f^* \ge f(w) - \lVert\nabla f(w)\rVert^2/(2\mu)$, that is

$$f(w) - f^* \le \frac{\lVert\nabla f(w)\rVert^2}{2\mu}.$$

| Symbol | Meaning |
|---|---|
| $\mu$ | The strong-convexity constant: here at least $\lambda = 0.001$ for the logistic loss |
| $\lVert\nabla f(w)\rVert$ | The size of the gradient at the current point |
| $f(w) - f^*$ | The gap the stopping rule is about |

Substituting $\mu = 10^{-3}$ and a gradient of $10^{-3}$: $(10^{-3})^2 / (2 \times 10^{-3}) = 5 \times 10^{-4}$, which is 500 times the tolerance of this lesson. The bound is a worst case, not a forecast: the actual gap can be far smaller. That is why the safe statement is about the guarantee, and why this lesson measures the gap directly with an exact $f^*$.

---

## Cheat Sheet

> [!cheatsheet] Comparing optimisers on one objective
> ### The moves
> - `w - s*g`: gradient descent. `v = b*v - s*g; w = w + v`: heavy ball. `y = w + b*(w - prev); w = y - s*grad(y)`: Nesterov.
> - Adam: `m = b1*m + (1-b1)*g`, `v = b2*v + (1-b2)*g*g`, `w -= s * (m/(1-b1**t)) / (sqrt(v/(1-b2**t)) + eps)`.
> - `w - np.linalg.solve(H, g)`: Newton. Never form the inverse.
> - `minimize(f, w0, jac=g, method="L-BFGS-B")`: a checked cross-check, from scipy.
> - Count `gradient calls`, `Hessian calls` and seconds next to the iterations.
>
> ### Decide
> - Quadratic: stable iff `s < 2/lambda_max`; best step `2/(lambda_max + lambda_min)`.
> - Momentum with `beta`: limit `2(1+beta)/lambda_max`; Nesterov: `(2+2*beta)/((1+2*beta)*lambda_max)`.
> - Few columns, smooth loss: Newton or L-BFGS. Many columns: L-BFGS or first-order with tuned step.
> - Tune every method on the same grid, or do not rank them.
>
> ### Numbers worth remembering
> - Logistic loss, 569 rows: `L = 3.3214`, `f* = 0.059829`, tuned iterations GD 210, momentum 150, Nesterov 112, Adam 152, Newton 8.
> - Quadratic, kappa 1000: GD 3,293, momentum 184, Nesterov 432, Adam 208, Newton 1.
> - Untuned `1/L` on the logistic loss: GD 9,526 against 210 tuned.
> - Measured edges on the quadratic (units of `1/L`): 2.000, 3.800, 1.357. Logistic edge: 47.5, which is `2/0.13985`.
> - Iterations per tenfold kappa: GD about x10, Nesterov about x3.4, Newton x1.
>
> ### Traps
> - One untuned step for all methods: ranks learning rates.
> - A rough `f*`: tolerance reached 59 iterations too early, true gap 7.25e-3.
> - A divergence test of 50 iterations: edge 2.028/L instead of 2.
> - Adam's bias correction outside the square root: first move 0.000316 instead of 0.01.
> - Velocity reset inside the loop: momentum is plain gradient descent.
>
> ### Before you ship
> - [ ] Derivatives checked against finite differences.
> - [ ] `f*` computed exactly, tolerance on `f - f*`.
> - [ ] Every method tuned on the same grid; the best step is not at the end of the grid.
> - [ ] Gradient and Hessian calls reported next to the iterations.
> - [ ] The recommendation names a measured number and a condition that would change it.

## Further Reading and Sources

- [Goh, "Why Momentum Really Works" (Distill, 2017)](https://distill.pub/2017/momentum/): states that each factor $|1 - \alpha\lambda_i|$ must be below 1, so workable step sizes satisfy $0 < \alpha\lambda_i < 2$; that momentum widens the range to $0 < \alpha\lambda_i < 2 + 2\beta$ ("a factor of 2"); and that momentum "essentially square roots the condition number" (sections 2, 5.2 and 10).
- [Kingma and Ba, "Adam: A Method for Stochastic Optimization" (arXiv 1412.6980)](https://arxiv.org/abs/1412.6980): the abstract describes Adam as a first-order method for stochastic objectives with little memory, invariant to diagonal rescaling of the gradients (section 7).
- [SciPy: `minimize(method='L-BFGS-B')`](https://docs.scipy.org/doc/scipy/reference/optimize.minimize-lbfgsb.html): the `ftol`, `gtol` and `maxiter` options used by the cross-check in the reference solution.
- [scikit-learn: toy datasets](https://scikit-learn.org/stable/datasets/toy_dataset.html): the breast-cancer data: 569 instances, 30 numeric attributes, 212 malignant and 357 benign (section 1).

## Next

You have finished Track 12. Return to the **[Optimisation for ML overview](../README.md)**, or continue with **[Track 13: Explainability and Fairness](../../13-explainability-and-fairness/README.md)**.

[← Previous Module](../07-non-convex-landscapes-in-deep-learning/README.md) | [Track Overview](../README.md) | [Next Track: Explainability and Fairness →](../../13-explainability-and-fairness/README.md)
