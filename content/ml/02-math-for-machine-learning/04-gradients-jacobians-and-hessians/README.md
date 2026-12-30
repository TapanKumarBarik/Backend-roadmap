# Module 04: Gradients, Jacobians, Hessians, and Convexity

> **Prerequisites:** [Track 02, Module 03: Derivatives, Partial Derivatives, and the Multivariable Chain Rule](../03-derivatives-partial-derivatives-and-chain-rule/README.md)  
> **Estimated Time:** 110-130 minutes with the lab and the programs  
> **Target Audience:** Backend engineers and machine learning practitioners who need a rigorous mathematical, geometric, and operational understanding of multivariable optimization, loss landscapes, local curvature, and conditioning to debug training instability in production.
>
> [!TIP]
> **The Golden Rule of Gradients, Curvature, and Convexity:** The gradient indicates only the direction of steepest local slope, but the Hessian dictates the landscape's geometry: never trust a gradient step without understanding local curvature. The largest eigenvalue $\lambda_{\max}$ of the Hessian sets the longest safe fixed step, $2/\lambda_{\max}$; the ratio $\kappa(H) = \lambda_{\max}/\lambda_{\min}$ decides how many steps gradient descent then needs, and a very large $\kappa$ means a thin valley where it zigzags instead of descending along the floor.

---

## Why This Matters

Every machine learning model trained via numerical optimization, from ordinary least squares and logistic regression to multi-billion parameter transformers, navigates a loss surface. At every step, the optimization algorithm queries local derivatives to answer two fundamental questions:
1. **Which way is downhill?** (First-order derivative: Gradient $\nabla f$)
2. **How does the slope change as we move, and how curved is the terrain?** (Second-order derivative: Hessian $H = \nabla^2 f$)

Two documented cases show why the second question matters.

**Rosenbrock's valley (1960).** Howard Rosenbrock published his curved-valley test function in *The Computer Journal* (vol. 3, no. 3, pp. 175-184) as a hard case for the minimisers of his day, and $f(x, y) = (1-x)^2 + 100(y - x^2)^2$ is still the first function people run a new optimiser on (SciPy ships it as `scipy.optimize.rosen`, with its gradient and Hessian). Its valley floor is easy to find and slow to follow: at the minimum $(1, 1)$ the Hessian is $\begin{bmatrix} 802 & -400 \\ -400 & 200 \end{bmatrix}$, with eigenvalues 0.3994 and 1001.6 and a condition number of 2,508 (computed in Section 4).

**Saddle points (Dauphin et al., 2014).** In "Identifying and attacking the saddle point problem in high-dimensional non-convex optimization" the authors argue, from statistical physics, random matrix theory and experiments, that in high dimensions the main difficulty is not local minima but the proliferation of saddle points, "surrounded by high error plateaus that can dramatically slow down learning, and give the illusory impression of the existence of a local minimum". A saddle is exactly a point where the gradient is zero and the Hessian has eigenvalues of both signs, which only a second-order look can tell apart from a minimum.

Below, the same two diseases are measured on the 569 tumours of the Wisconsin breast cancer data. Unscaled features give the Hessian of a logistic regression a condition number of 2.4e+12 and a longest stable step of 4.8e-06; standardising them gives 1.0e+05 and 0.60; and after 2000 gradient steps of the standard safe size (1/lambda_max, half the stability limit) the raw-unit model is at a loss of 0.3043 while the standardised one is at 0.0483.

---

## Build It Up: Four Tumours and the Shape of a Loss

### By Hand: The Hessian of a Least-Squares Loss

Real data: four tumours (rows 0, 19, 68 and 146) of scikit-learn's `load_breast_cancer` (Wolberg, Street and Mangasarian, UCI). A model predicts a tumour's mean area $y$ from its mean radius $x_1$ and mean perimeter $x_2$ with no intercept, $\hat y = w_1 x_1 + w_2 x_2$, and pays $f(w) = \frac{1}{2n}\sum_i (x_i \cdot w - y_i)^2$. All three quantities are standardised over the 569 tumours and rounded to one decimal:

| Tumour | 0 | 19 | 68 | 146 |
| :--- | ---: | ---: | ---: | ---: |
| $x_1$ (radius) | 1.1 | -0.2 | -1.4 | -0.7 |
| $x_2$ (perimeter) | 1.3 | -0.2 | -1.4 | -0.5 |
| $y$ (area) | 1.0 | -0.3 | -1.2 | -0.6 |

The gradient is $\nabla f = X^\top (Xw - y)/n$, and differentiating once more gives a Hessian that does not depend on $w$ or $y$: $H = X^\top X / n$. On paper: compute the three distinct entries of $H$; find its eigenvalues from $\lambda^2 - \operatorname{tr}(H)\lambda + \det(H) = 0$; give the condition number $\kappa = \lambda_{\max}/\lambda_{\min}$; and use the fact that gradient descent with a fixed step $\eta$ is stable only for $\eta < 2/\lambda_{\max}$.

**Pause here.** Do it before you open the answer.

<details><summary>Check your answer</summary>

$H_{11} = (1.21 + 0.04 + 1.96 + 0.49)/4 = 0.925$, $H_{22} = (1.69 + 0.04 + 1.96 + 0.25)/4 = 0.985$, $H_{12} = (1.43 + 0.04 + 1.96 + 0.35)/4 = 0.945$. The trace is 1.910 and the determinant $0.925 \cdot 0.985 - 0.945^2 = 0.0181$, so $\lambda = (1.910 \pm \sqrt{1.910^2 - 4 \cdot 0.0181})/2$, which gives 1.9005 and 0.0095. The condition number is about 200, and gradient descent is stable only for $\eta < 2/1.9005 = 1.052$. The two eigenvalues are so different because radius and perimeter of a tumour move together: along the direction where both grow the loss is steep, and along the direction where one grows and the other shrinks it is almost flat.

</details>

### The Slow Way: Try Step Sizes Until One Works

Without the Hessian, the usual route is trial and error: pick a step, run, and watch for divergence. The program tries six step sizes, each for up to 20,000 steps, and counts the steps until the loss is within $10^{-6}$ of its minimum.

### One Change at a Time: Read the Step Size From the Hessian

1. **Get $H$ from the gradient itself.** Nudging the gradient with central differences gives the same matrix as $X^\top X / n$ (the program prints the difference).
2. **Replace the trial runs with $2/\lambda_{\max}$.** The first eigenvalue computed above gives the stable limit, 1.052, without any run.
3. **Use the whole Hessian.** One Newton step, $w - H^{-1}\nabla f$, lands on the minimum of a quadratic. It is the cure for a thin valley, and it costs a linear solve, which is why large models use cheaper substitutes (the next module).
4. **Change the units.** The same four tumours in their own units (the radius and the perimeter as measured) have a condition number of 83,262 and a stable step of 2.4e-04.
5. **Read the signs.** The kind of stationary point comes from the signs of the eigenvalues.

The program uses the standard library only, so you can run it here.

```python
"""Curvature on paper and in code. Real data: four tumours (rows 0, 19, 68 and 146) of scikit-learn's breast cancer set (Wolberg, Street and
Mangasarian, UCI). The model predicts a tumour's mean area from its mean radius and mean perimeter with no intercept; the loss is
f(w) = 1/(2n) * sum((x . w - y)^2). Features and target are standardised over all 569 tumours and rounded to one decimal.
Standard library only."""
import math

X = [(1.1, 1.3), (-0.2, -0.2), (-1.4, -1.4), (-0.7, -0.5)]
Y = [1.0, -0.3, -1.2, -0.6]
RAW_X = [(17.99, 122.8), (13.54, 87.46), (9.029, 58.79), (11.8, 78.99)]  # the same tumours in their own units
N = len(X)


def loss(w, xs=X, ys=Y):
    return sum((a * w[0] + b * w[1] - y) ** 2 for (a, b), y in zip(xs, ys)) / (2 * N)


def gradient(w, xs=X, ys=Y):
    r = [a * w[0] + b * w[1] - y for (a, b), y in zip(xs, ys)]
    return [sum(ri * a for ri, (a, b) in zip(r, xs)) / N, sum(ri * b for ri, (a, b) in zip(r, xs)) / N]


def hessian(xs=X):
    """For a least-squares loss the Hessian is X^T X / n, the same everywhere."""
    return [[sum(a * a for a, b in xs) / N, sum(a * b for a, b in xs) / N], [sum(a * b for a, b in xs) / N, sum(b * b for a, b in xs) / N]]


def eigen2(h):
    """Eigenvalues of a symmetric 2x2 matrix [[a, b], [b, c]]: the roots of l^2 - trace l + det."""
    a, b, c = h[0][0], h[0][1], h[1][1]
    mid, rad = (a + c) / 2, math.sqrt(((a - c) / 2) ** 2 + b * b)
    return mid - rad, mid + rad


print("== by hand: the Hessian of the least-squares loss ==")
H = hessian()
lo, hi = eigen2(H)
print(f"H = [[{H[0][0]:.3f}, {H[0][1]:.3f}], [{H[1][0]:.3f}, {H[1][1]:.3f}]]")
print(f"trace {H[0][0] + H[1][1]:.3f}, determinant {H[0][0] * H[1][1] - H[0][1] ** 2:.4f}")
print(f"eigenvalues {lo:.4f} and {hi:.4f}, condition number {hi / lo:.0f}")
print(f"gradient descent is stable only for a step below 2 / {hi:.4f} = {2 / hi:.3f}")

# the minimum of the loss: solve H w = X^T y / n
b0 = sum(a * y for (a, b), y in zip(X, Y)) / N
b1 = sum(b * y for (a, b), y in zip(X, Y)) / N
det = H[0][0] * H[1][1] - H[0][1] ** 2
W_STAR = [(H[1][1] * b0 - H[0][1] * b1) / det, (H[0][0] * b1 - H[0][1] * b0) / det]
F_STAR = loss(W_STAR)
print(f"minimum at w = ({W_STAR[0]:.3f}, {W_STAR[1]:.3f}), loss {F_STAR:.4f}")

print()
print("== the slow way: try step sizes until one works ==")
print(f"{'step':>7}  {'result after at most 20000 steps':<44}")
for eta in (1.2, 1.06, 1.0, 0.5, 0.1, 0.01):
    w = [0.0, 0.0]
    outcome = None
    for step in range(1, 20001):
        g = gradient(w)
        w = [w[0] - eta * g[0], w[1] - eta * g[1]]
        gap = loss(w) - F_STAR
        if not math.isfinite(gap) or gap > 1e12:
            outcome = f"diverged at step {step}"
            break
        if gap < 1e-6:
            outcome = f"loss within 1e-6 of the minimum after {step} steps"
            break
    print(f"{eta:7.2f}  {outcome or 'still ' + format(gap, '.1e') + ' above the minimum'}")

print()
print("== one change: use the Hessian ==")
eta = 2 / (hi + lo)
w = [0.0, 0.0]
for step in range(1, 100001):
    g = gradient(w)
    w = [w[0] - eta * g[0], w[1] - eta * g[1]]
    if loss(w) - F_STAR < 1e-6:
        break
print(f"best fixed step 2 / (l_max + l_min) = {eta:.4f}: {step} steps")
# one Newton step: w - H^-1 g, with the 2x2 inverse written out
g = gradient([0.0, 0.0])
newton = [-(H[1][1] * g[0] - H[0][1] * g[1]) / det, -(H[0][0] * g[1] - H[0][1] * g[0]) / det]
print(f"one Newton step from zero: w = ({newton[0]:.3f}, {newton[1]:.3f}), loss gap {loss(newton) - F_STAR:.1e}")

# the Hessian from nudging the gradient (central differences of the gradient), no formula
def numeric_hessian(w, h=1e-5):
    cols = []
    for j in range(2):
        up, dn = list(w), list(w)
        up[j] += h
        dn[j] -= h
        gu, gd = gradient(up), gradient(dn)
        cols.append([(gu[i] - gd[i]) / (2 * h) for i in range(2)])
    return [[cols[0][0], cols[1][0]], [cols[0][1], cols[1][1]]]


Hn = numeric_hessian([0.3, -0.2])
print(f"largest difference between X^T X / n and a finite-difference Hessian: {max(abs(Hn[i][j] - H[i][j]) for i in range(2) for j in range(2)):.1e}")

print()
print("== the same tumours in their own units ==")
Hr = hessian(RAW_X)
lo_r, hi_r = eigen2(Hr)
print(f"H = [[{Hr[0][0]:.1f}, {Hr[0][1]:.1f}], [{Hr[1][0]:.1f}, {Hr[1][1]:.1f}]]")
print(f"eigenvalues {lo_r:.4f} and {hi_r:.1f}, condition number {hi_r / lo_r:,.0f}, stable step below {2 / hi_r:.1e}")

print()
print("== reading the signs of the curvature ==")
def kind(h):
    l1, l2 = eigen2(h)
    if l1 > 0:
        return "minimum (positive definite)"
    if l2 < 0:
        return "maximum (negative definite)"
    if l1 < 0 < l2:
        return "saddle (indefinite)"
    return "flat in some direction (semi-definite)"


for name, h in (("x^2 + y^2", [[2, 0], [0, 2]]), ("-(x^2 + y^2)", [[-2, 0], [0, -2]]), ("x^2 - y^2", [[2, 0], [0, -2]]), ("x^2 + 0 y^2", [[2, 0], [0, 0]]),
                ("Rosenbrock at (0, 0.1)", [[2 - 4 * 100 * 0.1, 0], [0, 200]]), ("Rosenbrock at (1, 1)", [[802, -400], [-400, 200]])):
    l1, l2 = eigen2(h)
    print(f"{name:<24} eigenvalues {l1:8.4f} {l2:9.4f}: {kind(h)}")
```

Observed output:

```text
== by hand: the Hessian of the least-squares loss ==
H = [[0.925, 0.945], [0.945, 0.985]]
trace 1.910, determinant 0.0181
eigenvalues 0.0095 and 1.9005, condition number 200
gradient descent is stable only for a step below 2 / 1.9005 = 1.052
minimum at w = (0.757, 0.122), loss 0.0021

== the slow way: try step sizes until one works ==
   step  result after at most 20000 steps            
   1.20  diverged at step 58
   1.06  diverged at step 996
   1.00  loss within 1e-6 of the minimum after 362 steps
   0.50  loss within 1e-6 of the minimum after 724 steps
   0.10  loss within 1e-6 of the minimum after 3627 steps
   0.01  still 2.2e-05 above the minimum

== one change: use the Hessian ==
best fixed step 2 / (l_max + l_min) = 1.0471: 639 steps
one Newton step from zero: w = (0.757, 0.122), loss gap 0.0e+00
largest difference between X^T X / n and a finite-difference Hessian: 7.7e-12

== the same tumours in their own units ==
H = [[181.9, 1214.1], [1214.1, 8106.2]]
eigenvalues 0.0995 and 8288.0, condition number 83,262, stable step below 2.4e-04

== reading the signs of the curvature ==
x^2 + y^2                eigenvalues   2.0000    2.0000: minimum (positive definite)
-(x^2 + y^2)             eigenvalues  -2.0000   -2.0000: maximum (negative definite)
x^2 - y^2                eigenvalues  -2.0000    2.0000: saddle (indefinite)
x^2 + 0 y^2              eigenvalues   0.0000    2.0000: flat in some direction (semi-definite)
Rosenbrock at (0, 0.1)   eigenvalues -38.0000  200.0000: saddle (indefinite)
Rosenbrock at (1, 1)     eigenvalues   0.3994 1001.6006: minimum (positive definite)
```

What to read in it. The Hessian and its eigenvalues are what you computed by hand. The step table: a step of 1.20 diverges at step 58, and 1.06, just above the limit of 1.052, looks fine for almost a thousand steps (996) before it explodes, because its error grows by only about 1.5% a step; 1.00 and 0.50 converge in 362 and 724 steps, 0.10 needs 3,627, and 0.01 is still 2.2e-05 above the minimum after 20,000. The best fixed step by the formula, $2/(\lambda_{\max} + \lambda_{\min}) = 1.0471$, needs 639 steps from this start, more than 1.0 does, because the start decides which direction dominates; what no fixed step can do is beat the contraction of about $(\kappa - 1)/(\kappa + 1) = 0.990$ per step, which is why a condition number of 200 means hundreds of steps. One Newton step has a loss gap of 0.0. In raw units the largest eigenvalue is 8,288 against 0.0995, a condition number of 83,262.

![Steps for gradient descent to converge against the step size, with the stable limit](images/steps-by-step-size.svg)

![Level sets of a narrow valley with the path of gradient descent and the Newton step](images/valley-path.svg)

### Try It: Shape a Bowl and Run Gradient Descent on It

Set the two curvatures of a quadratic bowl $f(x) = \frac{1}{2} x^\top H x$ and how far it is turned. The cells give its Hessian, the eigenvalues, what kind of point the origin is, the condition number, the safe step, and how many steps gradient descent needs to shrink its distance to the minimum 1,000 times at the step you choose (as a share of the safe limit). Colours show where $f$ is above zero (blue-green) and below zero (red).

<!-- play: m2-curvature-lab -->

Things to try:

- **"Narrow valley" (curvatures 100 and 1), step at 90% of the limit.** Condition number 100, safe step below 0.02, and 362 steps to shrink the distance 1,000 times. At 50% it takes 653 steps, and at 99% it takes 344.
- **Step at 100%.** The step equals the limit 0.02: the steep coordinate flips sign every step and never shrinks, so the cell says "never". At 110% it grows without bound.
- **"Tilted valley" (the same bowl turned 30 degrees).** The eigenvalues, the condition number and the safe step are unchanged, because they are properties of the bowl and not of the axes; the steps at 90% change to 306 because the start is now in a different place relative to the valley.
- **"Round bowl" at 50% of the limit.** Both curvatures are 2, the limit is 1, the step is 0.5 and the distance shrinks to zero in 1 step: this is what perfect conditioning (condition number 1) looks like.
- **"Saddle" (curvatures 2 and -2).** The point is a saddle and the cell says "never": gradient descent shrinks one coordinate and grows the other, and no step size fixes that.
- **"Flat ridge" (curvatures 2 and 0).** The kind is "flat in one direction": there is no unique minimum, and the path never moves along the flat axis.

---

## 1. How it works

To understand multivariable calculus in machine learning, we categorize functions by their input and output dimensionalities. Each combination produces a specific derivative object:

**Part 1: Multivariable Mapping Hierarchy**

```mermaid
flowchart LR
    S2S["Scalar -> Scalar<br/>f: R -> R"] -->|"1st Deriv"| D1["f'(x) in R<br/>(Scalar slope)"]
    V2S["Vector -> Scalar<br/>f: R^n -> R (Loss)"] -->|"1st Deriv"| GRAD["Gradient: grad f(x) in R^n<br/>(Steepest ascent)"]
    V2S -->|"2nd Deriv"| HESS["Hessian: H in R^(n x n)<br/>(Curvature matrix)"]
    V2V["Vector -> Vector<br/>F: R^n -> R^m (Layers)"] -->|"1st Deriv"| JAC["Jacobian: J in R^(m x n)<br/>(Local linear map)"]
```

**Part 2: Optimization Geometry**

```mermaid
flowchart TD
    GRAD["Gradient: grad f(x)"] -->|"Orthogonal to"| LEVEL["Level Sets: f(x) = c<br/>(Contour surfaces)"]
    HESS["Hessian: H(x)"] -->|"Eigenvalues lambda_i"| CURV["Curvature Spectrum<br/>(PSD -> Convex, Indefinite -> Saddle)"]
    CURV -->|"lambda_max / lambda_min"| COND["Condition Number kappa<br/>(Ravine geometry)"]
```

### The Gradient Vector: Orthogonality and Steepest Ascent

Consider a scalar loss function $f(\mathbf{x}): \mathbb{R}^n \to \mathbb{R}$. A **level set** (or contour hypersurface) is the set of all inputs that yield an identical loss value:
$$\mathcal{S}_c = \{\mathbf{x} \in \mathbb{R}^n \mid f(\mathbf{x}) = c\}$$

If you move along the level set, the loss does not change; the directional derivative in any direction tangent to the contour is precisely zero. The gradient vector $\nabla f(\mathbf{x}) \in \mathbb{R}^n$ points in the direction of maximum instantaneous rate of increase. Because no change occurs tangent to the contour, the gradient vector is mathematically guaranteed to be **strictly orthogonal (perpendicular)** to the tangent hyperplane of the level set at $\mathbf{x}$.

```mermaid
flowchart TD
    G["Gradient: grad f(x)<br/>(Steepest Ascent)"] -.->|"Perpendicular (90 deg)"| T["Tangent Vector: v<br/>on Level Curve f(x1, x2) = c (df = 0)"]
    D["Negative Gradient: -grad f(x)<br/>(Steepest Descent)"] -.->|"Perpendicular (90 deg)"| T
```

### The Jacobian Matrix: Local Linear Transformation

When a function maps a vector to another vector—such as a neural network hidden layer $\mathbf{h} = \sigma(W\mathbf{x} + \mathbf{b})$, an activation function, or a coordinate transformation $\mathbf{f}: \mathbb{R}^n \to \mathbb{R}^m$—a single gradient vector cannot represent the derivatives. 

Instead, the **Jacobian matrix** $J \in \mathbb{R}^{m \times n}$ gathers all $m \times n$ first-order partial derivatives. Geometrically, the Jacobian is the best local linear approximation of the vector-valued function. It maps an infinitesimal displacement vector $\mathrm{d}\mathbf{x} \in \mathbb{R}^n$ in the input space to an infinitesimal displacement vector $\mathrm{d}\mathbf{y} \in \mathbb{R}^m$ in the output space:
$$\mathrm{d}\mathbf{y} = J(\mathbf{x}) \, \mathrm{d}\mathbf{x}$$

### The Hessian Matrix: The Quadratic Surface and Curvature

The gradient informs us of the local tangent plane. However, the tangent plane is only a first-order linear approximation; it fails to capture bending. The **Hessian matrix** $H \in \mathbb{R}^{n \times n}$ captures second-order partial derivatives. It describes the local quadratic curvature of $f(\mathbf{x})$.

If you approximate the loss surface around a point $\mathbf{x}_0$ using a multivariable Taylor series:
$$f(\mathbf{x}_0 + \Delta\mathbf{x}) \approx f(\mathbf{x}_0) + \nabla f(\mathbf{x}_0)^\top \Delta\mathbf{x} + \frac{1}{2} \Delta\mathbf{x}^\top H(\mathbf{x}_0) \Delta\mathbf{x}$$

The quadratic term $\frac{1}{2} \Delta\mathbf{x}^\top H \Delta\mathbf{x}$ governs whether the surface curves upward, curves downward, or twists. The eigenvectors of $H$ define the **principal axes of curvature**, and the corresponding eigenvalues quantify the **rate of bending** along those axes.

---

## 2. Mathematical Foundation & Geometric Intuition

### 2.1 The Gradient Vector

Let $f: \mathbb{R}^n \to \mathbb{R}$ be a continuously differentiable function. The gradient $\nabla f(\mathbf{x})$ is defined as the column vector of first partial derivatives:

$$\nabla f(\mathbf{x}) = \begin{bmatrix} \frac{\partial f}{\partial x_1} \\ \frac{\partial f}{\partial x_2} \\ \vdots \\ \frac{\partial f}{\partial x_n} \end{bmatrix} \in \mathbb{R}^n$$

#### Proof: The Gradient is the Direction of Steepest Ascent
Let $\mathbf{u} \in \mathbb{R}^n$ be an arbitrary unit vector ($\|\mathbf{u}\|_2 = 1$). The directional derivative of $f$ in the direction $\mathbf{u}$ at point $\mathbf{x}$ is defined by:
$$D_{\mathbf{u}} f(\mathbf{x}) = \lim_{h \to 0} \frac{f(\mathbf{x} + h\mathbf{u}) - f(\mathbf{x})}{h} = \nabla f(\mathbf{x})^\top \mathbf{u}$$

Using the definition of the Euclidean inner product and the Cauchy-Schwarz inequality:
$$\nabla f(\mathbf{x})^\top \mathbf{u} = \|\nabla f(\mathbf{x})\|_2 \|\mathbf{u}\|_2 \cos \theta = \|\nabla f(\mathbf{x})\|_2 \cos \theta$$
where $\theta$ is the angle between the gradient vector $\nabla f(\mathbf{x})$ and the direction $\mathbf{u}$.

To maximize $D_{\mathbf{u}} f(\mathbf{x})$, we must maximize $\cos \theta$. The maximum occurs when $\cos \theta = 1 \implies \theta = 0$, meaning $\mathbf{u}$ points in the exact same direction as $\nabla f(\mathbf{x})$:
$$\mathbf{u}^* = \frac{\nabla f(\mathbf{x})}{\|\nabla f(\mathbf{x})\|_2}, \qquad \max_{\|\mathbf{u}\|=1} D_{\mathbf{u}} f(\mathbf{x}) = \|\nabla f(\mathbf{x})\|_2$$

Conversely, to minimize $D_{\mathbf{u}} f(\mathbf{x})$ (steepest descent), we choose $\cos \theta = -1 \implies \theta = \pi$:
$$\mathbf{u}_{\text{descent}}^* = -\frac{\nabla f(\mathbf{x})}{\|\nabla f(\mathbf{x})\|_2}, \qquad \min_{\|\mathbf{u}\|=1} D_{\mathbf{u}} f(\mathbf{x}) = -\|\nabla f(\mathbf{x})\|_2$$

This proves why the update rule for gradient descent:
$$\mathbf{x}_{t+1} = \mathbf{x}_t - \eta \nabla f(\mathbf{x}_t)$$
locally achieves the greatest rate of loss reduction per unit of Euclidean distance travelled.

---

### 2.2 The Jacobian Matrix

Let $\mathbf{f}: \mathbb{R}^n \to \mathbb{R}^m$ be a vector-valued function composed of $m$ coordinate functions:
$$\mathbf{f}(\mathbf{x}) = \begin{bmatrix} f_1(\mathbf{x}) \\ f_2(\mathbf{x}) \\ \vdots \\ f_m(\mathbf{x}) \end{bmatrix}, \qquad \mathbf{x} = \begin{bmatrix} x_1 \\ x_2 \\ \vdots \\ x_n \end{bmatrix}$$

The **Jacobian matrix** $J \in \mathbb{R}^{m \times n}$ contains all first-order partial derivatives:

$$J = \frac{\partial \mathbf{f}}{\partial \mathbf{x}} = \begin{bmatrix}
\frac{\partial f_1}{\partial x_1} & \frac{\partial f_1}{\partial x_2} & \dots & \frac{\partial f_1}{\partial x_n} \\
\frac{\partial f_2}{\partial x_1} & \frac{\partial f_2}{\partial x_2} & \dots & \frac{\partial f_2}{\partial x_n} \\
\vdots & \vdots & \ddots & \vdots \\
\frac{\partial f_m}{\partial x_1} & \frac{\partial f_m}{\partial x_2} & \dots & \frac{\partial f_m}{\partial x_n}
\end{bmatrix} = \begin{bmatrix} \nabla f_1(\mathbf{x})^\top \\ \nabla f_2(\mathbf{x})^\top \\ \vdots \\ \nabla f_m(\mathbf{x})^\top \end{bmatrix}$$

Each row $i$ of the Jacobian is the transposed gradient of the $i$-th component function, $\nabla f_i(\mathbf{x})^\top$.

#### The Multivariable Chain Rule in Matrix Form
Let $\mathbf{g}: \mathbb{R}^n \to \mathbb{R}^k$ and $\mathbf{f}: \mathbb{R}^k \to \mathbb{R}^m$. The composite function $\mathbf{h}(\mathbf{x}) = (\mathbf{f} \circ \mathbf{g})(\mathbf{x}) = \mathbf{f}(\mathbf{g}(\mathbf{x}))$ has Jacobian matrix:

$$J_{\mathbf{h}}(\mathbf{x}) = J_{\mathbf{f}}(\mathbf{g}(\mathbf{x})) \, J_{\mathbf{g}}(\mathbf{x}) \in \mathbb{R}^{m \times n}$$

Notice how dimensions match: $(m \times k) \times (k \times n) = (m \times n)$.

#### Connection to Deep Learning: Vector-Jacobian Products (VJPs)
In reverse-mode automatic differentiation (backpropagation), we have a scalar loss $L: \mathbb{R}^m \to \mathbb{R}$ computed after an intermediate layer $\mathbf{y} = \mathbf{f}(\mathbf{x})$. By the chain rule:
$$\nabla_{\mathbf{x}} L = J_{\mathbf{f}}(\mathbf{x})^\top \nabla_{\mathbf{y}} L$$

Computing the explicit $m \times n$ Jacobian matrix and then multiplying it by the upstream gradient vector $\nabla_{\mathbf{y}} L \in \mathbb{R}^m$ would require $\mathcal{O}(mn)$ memory and time. Instead, autodiff frameworks (such as PyTorch and JAX) compute the **Vector-Jacobian Product (VJP)** directly:
$$\text{vjp}(\mathbf{v}) = \mathbf{v}^\top J_{\mathbf{f}}(\mathbf{x})$$
without ever materializing the full Jacobian matrix in memory.

---

### 2.3 The Hessian Matrix

For a twice-differentiable scalar function $f: \mathbb{R}^n \to \mathbb{R}$, the **Hessian matrix** $H(\mathbf{x}) \in \mathbb{R}^{n \times n}$ is the square matrix of second-order partial derivatives:

$$H(\mathbf{x}) = \nabla^2 f(\mathbf{x}) = \begin{bmatrix}
\frac{\partial^2 f}{\partial x_1^2} & \frac{\partial^2 f}{\partial x_1 \partial x_2} & \dots & \frac{\partial^2 f}{\partial x_1 \partial x_n} \\
\frac{\partial^2 f}{\partial x_2 \partial x_1} & \frac{\partial^2 f}{\partial x_2^2} & \dots & \frac{\partial^2 f}{\partial x_2 \partial x_n} \\
\vdots & \vdots & \ddots & \vdots \\
\frac{\partial^2 f}{\partial x_n \partial x_1} & \frac{\partial^2 f}{\partial x_n \partial x_2} & \dots & \frac{\partial^2 f}{\partial x_n^2}
\end{bmatrix}$$

#### Symmetry: Clairaut's / Schwarz's Theorem
If all second partial derivatives of $f$ are continuous on an open domain $U \subseteq \mathbb{R}^n$ ($f \in C^2$), then mixed partial derivatives are equal:
$$\frac{\partial^2 f}{\partial x_i \partial x_j} = \frac{\partial^2 f}{\partial x_j \partial x_i} \qquad \forall i, j$$

Consequently, the Hessian matrix is **strictly symmetric**:
$$H(\mathbf{x}) = H(\mathbf{x})^\top$$

Because $H$ is a real symmetric matrix, the **Spectral Theorem** guarantees that:
1. All $n$ eigenvalues $\lambda_1, \lambda_2, \dots, \lambda_n$ of $H$ are purely real numbers.
2. The eigenvectors $\mathbf{v}_1, \mathbf{v}_2, \dots, \mathbf{v}_n$ are mutually orthogonal and form an orthonormal basis of $\mathbb{R}^n$:
   $$H = Q \Lambda Q^\top = \sum_{i=1}^n \lambda_i \mathbf{v}_i \mathbf{v}_i^\top, \qquad Q^\top Q = I$$

---

### 2.4 Multivariable Taylor Series Expansion

To approximate a function $f(\mathbf{x})$ near an operating point $\mathbf{x}_0$, we write its Taylor series expansion up to second order:

$$f(\mathbf{x}_0 + \Delta\mathbf{x}) = f(\mathbf{x}_0) + \nabla f(\mathbf{x}_0)^\top \Delta\mathbf{x} + \frac{1}{2} \Delta\mathbf{x}^\top H(\mathbf{x}_0) \Delta\mathbf{x} + \mathcal{O}(\|\Delta\mathbf{x}\|_2^3)$$

Let us decompose the quadratic form $\Delta\mathbf{x}^\top H \Delta\mathbf{x}$ using the orthonormal eigenvectors of $H$. Express $\Delta\mathbf{x}$ in the eigenvector coordinate basis $\Delta\mathbf{x} = \sum_{i=1}^n c_i \mathbf{v}_i$:

$$\Delta\mathbf{x}^\top H \Delta\mathbf{x} = \left(\sum_{i=1}^n c_i \mathbf{v}_i\right)^\top \left(\sum_{j=1}^n \lambda_j c_j \mathbf{v}_j\right) = \sum_{i=1}^n \lambda_i c_i^2$$

This reveals the geometric meaning of the Hessian:
- Along eigenvector direction $\mathbf{v}_i$, the second derivative of the loss is exactly the eigenvalue $\lambda_i$.
- If $\lambda_i > 0$, moving along $\mathbf{v}_i$ curves upward (bowl-shaped).
- If $\lambda_i < 0$, moving along $\mathbf{v}_i$ curves downward (inverted bowl).
- If $\lambda_i = 0$, moving along $\mathbf{v}_i$ is locally flat (degenerate).

---

### 2.5 Convex Sets, Convex Functions, and Positive Semidefiniteness

Convexity is the property that separates tractable optimization problems from intractable ones.

#### Convex Sets
A set $C \subseteq \mathbb{R}^n$ is **convex** if the line segment connecting any two points in $C$ lies entirely within $C$:
$$\forall \mathbf{x}, \mathbf{y} \in C \quad \text{and} \quad \forall \theta \in [0, 1] \implies \theta\mathbf{x} + (1-\theta)\mathbf{y} \in C$$

#### Convex Functions
A function $f: C \to \mathbb{R}$ defined on a convex set $C$ is **convex** if the chord connecting $( \mathbf{x}, f(\mathbf{x}) )$ and $( \mathbf{y}, f(\mathbf{y}) )$ lies above or on the graph of $f$:
$$f(\theta\mathbf{x} + (1-\theta)\mathbf{y}) \le \theta f(\mathbf{x}) + (1-\theta)f(\mathbf{y}) \qquad \forall \mathbf{x}, \mathbf{y} \in C, \; \theta \in [0, 1]$$

```mermaid
flowchart TD
    DEF["Definition:<br/>f(theta x + (1-theta)y) <= theta f(x) + (1-theta)f(y)"]
    FO["First-Order Condition:<br/>f(y) >= f(x) + grad f(x)^T (y - x)"]
    SO["Second-Order Condition:<br/>Hessian H(x) is Positive Semi-Definite (PSD)"]
    DEF <--> FO
    FO <--> SO
```

#### First-Order Condition for Convexity
For a continuously differentiable function $f$, convexity is equivalent to stating that the first-order Taylor approximation is a global lower bound on the function:
$$f(\mathbf{y}) \ge f(\mathbf{x}) + \nabla f(\mathbf{x})^\top (\mathbf{y} - \mathbf{x}) \qquad \forall \mathbf{x}, \mathbf{y} \in C$$

*Consequence for ML:* If $\nabla f(\mathbf{x}^*) = \mathbf{0}$, then for all $\mathbf{y} \in C$, $f(\mathbf{y}) \ge f(\mathbf{x}^*) + \mathbf{0}^\top(\mathbf{y} - \mathbf{x}^*) = f(\mathbf{x}^*)$. Thus, **every stationary point of a convex function is a global minimum**.

#### Second-Order Condition: Positive Semidefiniteness (PSD)
For a twice continuously differentiable function $f$, $f$ is convex on $C$ if and only if its Hessian matrix is **positive semi-definite (PSD)** everywhere on $C$:
$$H(\mathbf{x}) \succeq 0 \iff \mathbf{z}^\top H(\mathbf{x}) \mathbf{z} \ge 0 \quad \forall \mathbf{z} \in \mathbb{R}^n, \; \forall \mathbf{x} \in C$$

In terms of eigenvalues:
$$H(\mathbf{x}) \succeq 0 \iff \lambda_i(H(\mathbf{x})) \ge 0 \quad \forall i \in \{1, 2, \dots, n\}$$

If $H(\mathbf{x}) \succ 0$ (all $\lambda_i > 0$), $f$ is **strictly convex**, guaranteeing that the global minimum is unique.

---

### 2.6 Stationary Points and Curvature Classification

A point $\mathbf{x}^*$ is a **stationary point** (or critical point) of $f$ if:
$$\nabla f(\mathbf{x}^*) = \mathbf{0}$$

At a stationary point, the linear term in the Taylor expansion vanishes:
$$f(\mathbf{x}^* + \Delta\mathbf{x}) - f(\mathbf{x}^*) \approx \frac{1}{2} \Delta\mathbf{x}^\top H(\mathbf{x}^*) \Delta\mathbf{x}$$

The local nature of $\mathbf{x}^*$ is determined entirely by the eigenvalues of $H(\mathbf{x}^*)$:

| Eigenvalue Condition of $H(\mathbf{x}^*)$ | Matrix Definiteness | Geometric Classification | Optimization Consequence |
| :--- | :--- | :--- | :--- |
| All $\lambda_i > 0$ | Positive Definite ($H \succ 0$) | **Local Minimum** (Strict) | Gradient descent converges locally to optimal solution |
| All $\lambda_i < 0$ | Negative Definite ($H \prec 0$) | **Local Maximum** (Strict) | Gradient ascent converges; descent repels away |
| $\exists \lambda_i > 0$ and $\exists \lambda_j < 0$ | Indefinite | **Saddle Point** | Gradient descent can stall or traverse slowly along unstable manifold |
| $\lambda_i \ge 0$, at least one $\lambda_k = 0$ | Positive Semi-Definite ($H \succeq 0$) | **Degenerate Valley / Ridge** | Flat canyon; infinite non-isolated minima possible |
| $\lambda_i \le 0$, at least one $\lambda_k = 0$ | Negative Semi-Definite ($H \preceq 0$) | **Degenerate Plateau** | Flat crest; non-isolated maxima |

**Part 1: Definite Stationary Points (Strict Extrema)**

```mermaid
flowchart TD
    SP["Stationary Point: grad f(x*) = 0"] --> EIG["Hessian Eigenvalues lambda_i"]
    EIG -->|"All lambda_i > 0"| LMIN["Strict Local Minimum<br/>(Convex Basin)"]
    EIG -->|"All lambda_i < 0"| LMAX["Strict Local Maximum<br/>(Concave Peak)"]
```

**Part 2: Indefinite & Degenerate Stationary Points**

```mermaid
flowchart TD
    SP2["Stationary Point: grad f(x*) = 0"] --> EIG2["Hessian Eigenvalues lambda_i"]
    EIG2 -->|"Mixed + and -"| SADDLE["Saddle Point<br/>(Escapable along negative eigenvectors)"]
    EIG2 -->|"Some 0, rest >= 0"| VALLEY["Flat Valley / Ridge<br/>(Higher-order analysis needed)"]
```

---

### 2.7 Condition Number and Ill-Conditioned Ravines

Even when a function is strictly convex ($H \succ 0$), gradient descent can fail catastrophically if the surface is poorly conditioned.

The **condition number** of a positive definite Hessian matrix is defined as the ratio of its extreme eigenvalues:
$$\kappa(H) = \frac{\lambda_{\max}(H)}{\lambda_{\min}(H)} \ge 1$$

#### Geometric Interpretation: Elliptical Level Sets
Consider the quadratic loss function:
$$f(\mathbf{x}) = \frac{1}{2} \mathbf{x}^\top H \mathbf{x}$$
The level sets $\{\mathbf{x} \mid f(\mathbf{x}) = c\}$ are ellipsoids. The lengths of the semi-axes of these ellipsoids are proportional to $\frac{1}{\sqrt{\lambda_i}}$.
- When $\kappa(H) = 1$ (e.g., $H = cI$), level sets are perfect hyperspheres. The gradient $\nabla f(\mathbf{x}) = H\mathbf{x} = c\mathbf{x}$ points **directly toward the global minimum at the origin**. Gradient descent converges in exactly one step with learning rate $\eta = 1/c$.
- When $\kappa(H) \gg 1$, level sets are elongated ellipsoids (an ill-conditioned ravine or canyon). The gradient vector points almost perpendicular to the long axis of the valley, driving updates into the opposite wall rather than toward the true minimum along the valley floor.

```
                  Ill-Conditioned Contour Lines (kappa = 100)
                  
          x2 ^             /-------------\
             |            /       .       \
             |           |     .             |
             |---------->|   . (Zig-Zagging) |<---------- \nabla f is steep here
             |           |     .             |
             |            \       .       /
             |             \-------------/
             +-----------------------------------------> x1
                                  ^
                                  |
               Slow, low-curvature floor (lambda_min)
```

The convergence rate of gradient descent with optimal step size $\eta^* = \frac{2}{\lambda_{\max} + \lambda_{\min}}$ on a quadratic function satisfies:
$$\|\mathbf{x}_t - \mathbf{x}^*\|_2 \le \left( \frac{\kappa(H) - 1}{\kappa(H) + 1} \right)^t \|\mathbf{x}_0 - \mathbf{x}^*\|_2$$

Notice what happens as $\kappa(H)$ grows:
- If $\kappa = 1$: contraction factor is $\frac{1 - 1}{1 + 1} = 0$ (instant convergence).
- If $\kappa = 10$: contraction factor is $\frac{9}{11} \approx 0.818$.
- If $\kappa = 10^4$: contraction factor is $\frac{9999}{10001} \approx 0.9998$ (thousands of iterations needed).
- If $\kappa = 10^7$: contraction factor is $1 - 2 \times 10^{-7}$ (effective stagnation).

---

## 3. Real Case Study: Rosenbrock's Valley, and the Hessian of a Real Logistic Regression

Two things make a loss hard to descend: a narrow valley (a large ratio of curvatures, as in Rosenbrock's function) and, in high dimensions, saddle points. Section 4 measures both on Rosenbrock's function; this section measures the first on real data, with the logistic regression of the 569 breast tumours, and starts from the derivation of its Hessian.

### Deriving the Hessian of Logistic Regression

The loss is the mean binary cross-entropy:

$$\mathcal{L}(\mathbf{w}) = -\frac{1}{N} \sum_{i=1}^N \left[ y_i \log \sigma(\mathbf{w}^\top \mathbf{x}_i) + (1 - y_i) \log(1 - \sigma(\mathbf{w}^\top \mathbf{x}_i)) \right]$$
where $\sigma(z) = \frac{1}{1 + e^{-z}}$ and $p_i = \sigma(\mathbf{w}^\top \mathbf{x}_i)$.

Its gradient with respect to $\mathbf{w} \in \mathbb{R}^d$ is:
$$\nabla_{\mathbf{w}} \mathcal{L} = \frac{1}{N} \sum_{i=1}^N (p_i - y_i)\mathbf{x}_i = \frac{1}{N} X^\top (\mathbf{p} - \mathbf{y})$$
where $X \in \mathbb{R}^{N \times d}$ is the feature matrix, and $\mathbf{p} \in \mathbb{R}^N$ is the model prediction vector.

Differentiating once more:
$$H = \nabla_{\mathbf{w}}^2 \mathcal{L} = \frac{1}{N} \sum_{i=1}^N p_i (1 - p_i) \mathbf{x}_i \mathbf{x}_i^\top = \frac{1}{N} X^\top S X$$
where $S = \text{diag}(p_1(1-p_1), \dots, p_N(1-p_N))$.

Because $p_i \in (0, 1)$, every diagonal element of $S$ satisfies $0 < p_i(1-p_i) \le 0.25$. For any vector $\mathbf{z} \in \mathbb{R}^d$:
$$\mathbf{z}^\top H \mathbf{z} = \frac{1}{N} (X\mathbf{z})^\top S (X\mathbf{z}) = \frac{1}{N} \sum_{i=1}^N S_{ii} (X\mathbf{z})_i^2 \ge 0$$

So **the Hessian of logistic regression is positive semi-definite everywhere** and the loss is convex: every point with zero gradient is a global minimum. Convex does not mean easy to descend, as the next paragraphs show.

### What the Hessian Says About Units (Measured)

The diagonal of $H$ is $H_{jj} = \frac{1}{N}\sum_i p_i(1-p_i)\,x_{ij}^2$: it scales with the mean square of feature $j$. At $\mathbf{w} = 0$ every $p_i$ is 0.5, so $H = 0.25\,X^\top X/N$ exactly, and one can read the curvature straight off the data. Workflow 2 does that for the 30 features and a bias of the breast cancer data:

| | Smallest eigenvalue | Largest eigenvalue | Condition number | Stable step below |
| :--- | ---: | ---: | ---: | ---: |
| Raw units | 1.75e-07 | 4.16e+05 | 2.4e+12 | 4.8e-06 |
| Standardised | 3.33e-05 | 3.32e+00 | 1.0e+05 | 0.60 |

With the standard fixed step $1/\lambda_{\max}$, 2000 steps from zero reach a loss of 0.3043 in raw units and 0.0483 in standardised units (the fitted model's loss is 0.0049). The step is limited by the one steepest direction, and everything else crawls: this is a condition number at work, not a bug.

Standardising removed 7 orders of magnitude of the condition number, from 2.4e+12 to 1.0e+05, and no more, because what is left is correlation: radius, perimeter and area of a tumour move together. Scaling removes units; it does not remove correlated columns (the four-tumour example above has a condition number of 200 after standardising, for the same reason).

![Condition number of the Hessian in raw units and after standardising, for two real problems](images/condition-by-scaling.svg)

---

## 4. Hands-on Implementation from Scratch

We implement the analytical Gradient, Jacobian, and Hessian from scratch in pure NumPy using the canonical benchmark for non-convex optimization: the **Rosenbrock function** (also known as *Rosenbrock's banana function* or the *valley of death*):

$$f(x, y) = (a - x)^2 + b(y - x^2)^2$$
typically evaluated with $a = 1, b = 100$.

### Analytical Derivations for the Rosenbrock Function

**1. Gradient:**
$$\frac{\partial f}{\partial x} = -2(a - x) - 4bx(y - x^2)$$
$$\frac{\partial f}{\partial y} = 2b(y - x^2)$$
$$\nabla f(x, y) = \begin{bmatrix} -2(a - x) - 4bx(y - x^2) \\ 2b(y - x^2) \end{bmatrix}$$

**2. Hessian:**
$$\frac{\partial^2 f}{\partial x^2} = 2 - 4by + 12bx^2$$
$$\frac{\partial^2 f}{\partial x \partial y} = \frac{\partial^2 f}{\partial y \partial x} = -4bx$$
$$\frac{\partial^2 f}{\partial y^2} = 2b$$

$$H(x, y) = \begin{bmatrix} 2 - 4by + 12bx^2 & -4bx \\ -4bx & 2b \end{bmatrix}$$

At the global minimum $(a, a^2) = (1, 1)$:
$$H(1, 1) = \begin{bmatrix} 2 - 400(1) + 1200(1) & -400(1) \\ -400(1) & 200 \end{bmatrix} = \begin{bmatrix} 802 & -400 \\ -400 & 200 \end{bmatrix}$$

### Executable Python Implementation

```python
"""Analytical Gradient, Jacobian, Hessian, and Curvature Analysis in pure NumPy.

Analyzes the Rosenbrock function, verifies analytical derivatives using finite differences,
computes the spectral decomposition of the Hessian, and evaluates the condition number.
"""

from typing import Callable, Tuple
import numpy as np


def rosenbrock(x: np.ndarray, a: float = 1.0, b: float = 100.0) -> float:
    """Evaluate 2D Rosenbrock function f(x, y) = (a - x)^2 + b * (y - x^2)^2."""
    return float((a - x[0]) ** 2 + b * (x[1] - x[0] ** 2) ** 2)


def rosenbrock_grad(x: np.ndarray, a: float = 1.0, b: float = 100.0) -> np.ndarray:
    """Compute analytical gradient vector grad f(x) in R^2."""
    df_dx0 = -2.0 * (a - x[0]) - 4.0 * b * x[0] * (x[1] - x[0] ** 2)
    df_dx1 = 2.0 * b * (x[1] - x[0] ** 2)
    return np.array([df_dx0, df_dx1], dtype=np.float64)


def rosenbrock_hessian(x: np.ndarray, a: float = 1.0, b: float = 100.0) -> np.ndarray:
    """Compute analytical Hessian matrix H(x) in R^(2x2)."""
    d2f_dx0_2 = 2.0 - 4.0 * b * x[1] + 12.0 * b * (x[0] ** 2)
    d2f_dx0_dx1 = -4.0 * b * x[0]
    d2f_dx1_2 = 2.0 * b
    return np.array(
        [[d2f_dx0_2, d2f_dx0_dx1], [d2f_dx0_dx1, d2f_dx1_2]], dtype=np.float64
    )


def numerical_gradient(
    f: Callable[[np.ndarray], float], x: np.ndarray, eps: float = 1e-6
) -> np.ndarray:
    """Compute numerical gradient using central finite differences."""
    grad = np.zeros_like(x, dtype=np.float64)
    for i in range(len(x)):
        x_plus = x.copy()
        x_minus = x.copy()
        x_plus[i] += eps
        x_minus[i] -= eps
        grad[i] = (f(x_plus) - f(x_minus)) / (2.0 * eps)
    return grad


def numerical_hessian(
    f: Callable[[np.ndarray], float], x: np.ndarray, eps: float = 1e-5
) -> np.ndarray:
    """Compute numerical Hessian using central finite differences."""
    n = len(x)
    H = np.zeros((n, n), dtype=np.float64)
    for i in range(n):
        for j in range(n):
            if i == j:
                x_p = x.copy()
                x_m = x.copy()
                x_p[i] += eps
                x_m[i] -= eps
                H[i, i] = (f(x_p) - 2.0 * f(x) + f(x_m)) / (eps**2)
            else:
                x_pp = x.copy()
                x_pm = x.copy()
                x_mp = x.copy()
                x_mm = x.copy()
                x_pp[i] += eps
                x_pp[j] += eps
                x_pm[i] += eps
                x_pm[j] -= eps
                x_mp[i] -= eps
                x_mp[j] += eps
                x_mm[i] -= eps
                x_mm[j] -= eps
                H[i, j] = (f(x_pp) - f(x_pm) - f(x_mp) + f(x_mm)) / (
                    4.0 * (eps**2)
                )
    return H


def vector_valued_transform(x: np.ndarray) -> np.ndarray:
    """Nonlinear mapping F: R^2 -> R^3 to demonstrate Jacobian computation."""
    return np.array(
        [x[0] ** 2 + x[1], np.sin(x[0]) * np.cos(x[1]), np.exp(x[0] * x[1])],
        dtype=np.float64,
    )


def numerical_jacobian(
    F: Callable[[np.ndarray], np.ndarray], x: np.ndarray, eps: float = 1e-6
) -> np.ndarray:
    """Compute Jacobian matrix J in R^(m x n) using central finite differences."""
    y0 = F(x)
    m = len(y0)
    n = len(x)
    J = np.zeros((m, n), dtype=np.float64)
    for j in range(n):
        x_p = x.copy()
        x_m = x.copy()
        x_p[j] += eps
        x_m[j] -= eps
        J[:, j] = (F(x_p) - F(x_m)) / (2.0 * eps)
    return J


def analyze_curvature(
    pt_name: str, pt: np.ndarray
) -> Tuple[np.ndarray, np.ndarray, float, bool]:
    """Perform complete first- and second-order analysis at a given point."""
    val = rosenbrock(pt)
    grad_ana = rosenbrock_grad(pt)
    H_ana = rosenbrock_hessian(pt)

    # Spectral decomposition of symmetric Hessian
    eigvals, eigvecs = np.linalg.eigh(H_ana)

    # Condition number calculation
    if eigvals[0] > 1e-12:
        cond_num = float(eigvals[-1] / eigvals[0])
    else:
        cond_num = float(np.inf)

    # Check Positive Semi-Definiteness (all lambda >= 0)
    is_psd = bool(np.all(eigvals >= -1e-12))

    print(f"\n{'='*25} Point: {pt_name} (x = {pt}) {'='*25}")
    print(f"  Loss Value f(x)       : {val:.6f}")
    print(
        f"  Gradient Vector       : [{grad_ana[0]:.4e}, {grad_ana[1]:.4e}] (norm: {np.linalg.norm(grad_ana):.4e})"
    )
    print(f"  Hessian Matrix        :\n{H_ana}")
    print(
        f"  Eigenvalues           : [{eigvals[0]:.6e}, {eigvals[1]:.6e}]"
    )
    print(f"  Condition Number kappa: {cond_num:.2f}")
    print(f"  Is Positive Semi-Def? : {is_psd}")

    if is_psd and np.linalg.norm(grad_ana) < 1e-6:
        print("  Classification        : STRICT LOCAL MINIMUM (Optimal)")
    elif np.any(eigvals < -1e-12) and np.any(eigvals > 1e-12):
        print("  Classification        : SADDLE POINT / HYPERBOLIC CURVATURE")
    elif is_psd:
        print("  Classification        : LOCALLY CONVEX REGION (Steep Valley)")
    else:
        print("  Classification        : CONCAVE / NEGATIVE CURVATURE")

    return grad_ana, H_ana, cond_num, is_psd


if __name__ == "__main__":
    # 1. Verify Analytical vs Numerical on Global Minimum
    x_opt = np.array([1.0, 1.0])
    g_a = rosenbrock_grad(x_opt)
    g_n = numerical_gradient(rosenbrock, x_opt)
    H_a = rosenbrock_hessian(x_opt)
    H_n = numerical_hessian(rosenbrock, x_opt)

    print("Derivatives Verification at (1.0, 1.0):")
    print(f"  Gradient Max Difference: {np.max(np.abs(g_a - g_n)):.2e}")
    print(f"  Hessian Max Difference : {np.max(np.abs(H_a - H_n)):.2e}")

    # 2. Analyze Multiple Canonical Points
    points = [
        ("Global Minimum", np.array([1.0, 1.0])),
        ("Flat Saddle-like Region", np.array([0.0, 0.0])),
        ("Negative Curvature Ridge", np.array([0.0, 0.1])),
        ("High-Curvature Valley Wall", np.array([-1.0, 1.0])),
    ]

    for name, p in points:
        analyze_curvature(name, p)

    # 3. Demonstration of Vector-Valued Jacobian
    x_v = np.array([0.5, 1.2])
    J_num = numerical_jacobian(vector_valued_transform, x_v)
    print(f"\n{'='*25} Jacobian of F: R^2 -> R^3 at x = {x_v} {'='*25}")
    print(f"  Jacobian Shape: {J_num.shape} (m=3 outputs, n=2 inputs)")
    print(f"  J Matrix:\n{J_num}")
```

### Observed Output

The captured output of the program above, run with NumPy 2.5. The Hessian is checked against finite differences of the gradient, and the classification follows the signs of the eigenvalues.

```text
Derivatives Verification at (1.0, 1.0):
  Gradient Max Difference: 4.00e-10
  Hessian Max Difference : 2.16e-08

========================= Point: Global Minimum (x = [1. 1.]) =========================
  Loss Value f(x)       : 0.000000
  Gradient Vector       : [-0.0000e+00, 0.0000e+00] (norm: 0.0000e+00)
  Hessian Matrix        :
[[ 802. -400.]
 [-400.  200.]]
  Eigenvalues           : [3.993608e-01, 1.001601e+03]
  Condition Number kappa: 2508.01
  Is Positive Semi-Def? : True
  Classification        : STRICT LOCAL MINIMUM (Optimal)

========================= Point: Flat Saddle-like Region (x = [0. 0.]) =========================
  Loss Value f(x)       : 1.000000
  Gradient Vector       : [-2.0000e+00, 0.0000e+00] (norm: 2.0000e+00)
  Hessian Matrix        :
[[  2.  -0.]
 [ -0. 200.]]
  Eigenvalues           : [2.000000e+00, 2.000000e+02]
  Condition Number kappa: 100.00
  Is Positive Semi-Def? : True
  Classification        : LOCALLY CONVEX REGION (Steep Valley)

========================= Point: Negative Curvature Ridge (x = [0.  0.1]) =========================
  Loss Value f(x)       : 2.000000
  Gradient Vector       : [-2.0000e+00, 2.0000e+01] (norm: 2.0100e+01)
  Hessian Matrix        :
[[-38.  -0.]
 [ -0. 200.]]
  Eigenvalues           : [-3.800000e+01, 2.000000e+02]
  Condition Number kappa: inf
  Is Positive Semi-Def? : False
  Classification        : SADDLE POINT / HYPERBOLIC CURVATURE

========================= Point: High-Curvature Valley Wall (x = [-1.  1.]) =========================
  Loss Value f(x)       : 4.000000
  Gradient Vector       : [-4.0000e+00, 0.0000e+00] (norm: 4.0000e+00)
  Hessian Matrix        :
[[802. 400.]
 [400. 200.]]
  Eigenvalues           : [3.993608e-01, 1.001601e+03]
  Condition Number kappa: 2508.01
  Is Positive Semi-Def? : True
  Classification        : LOCALLY CONVEX REGION (Steep Valley)

========================= Jacobian of F: R^2 -> R^3 at x = [0.5 1.2] =========================
  Jacobian Shape: (3, 2) (m=3 outputs, n=2 inputs)
  J Matrix:
[[ 1.          1.        ]
 [ 0.31799885 -0.44684334]
 [ 2.18654256  0.9110594 ]]
```

What to read in it. At the minimum $(1, 1)$ the finite-difference gradient differs from the formula by 4.00e-10 and the Hessian by 2.16e-08; the eigenvalues 0.3994 and 1001.6 give a condition number of 2,508. At $(0, 0.1)$ the Hessian has an eigenvalue of -38 and one of +200: a saddle, which a gradient norm alone could not distinguish from a minimum. The Jacobian of the vector function $F: \mathbb{R}^2 \to \mathbb{R}^3$ is a 3 by 2 matrix, one row per output.

![Contours of the Rosenbrock function with the eigenvalues of the Hessian at four points](images/rosenbrock-valley.svg)

### Workflow 2: The Hessian of Logistic Regression on 569 Real Tumours

```python
"""The Hessian of logistic regression on real data: 569 breast tumours, 30 features and a bias, raw units against standardised units.
Needs numpy, scipy and scikit-learn. The loss is the mean log loss; its Hessian is X^T S X / n with S = diag(p (1 - p))."""
import numpy as np
from scipy.special import expit
from sklearn.datasets import load_breast_cancer
from sklearn.linear_model import LogisticRegression

X0, t = load_breast_cancer(return_X_y=True)
y = (t == 0).astype(float)  # 1 = malignant
n = len(y)


def design(X):
    return np.c_[X, np.ones(n)]


def loss_grad_hess(A, w):
    z = A @ w
    p = expit(z)
    loss = float(np.mean(np.logaddexp(0, z) - y * z))
    g = A.T @ (p - y) / n
    H = (A * (p * (1 - p))[:, None]).T @ A / n
    return loss, g, H


raw = design(X0)
std = design((X0 - X0.mean(0)) / X0.std(0))
print("== curvature at w = 0, where every p is 0.5 and S = 0.25 I ==")
info = {}
for name, A in (("raw units", raw), ("standardised", std)):
    _, g, H = loss_grad_hess(A, np.zeros(A.shape[1]))
    ev = np.linalg.eigvalsh(H)
    info[name] = (A, ev)
    print(f"{name:12s}: smallest eigenvalue {ev[0]:.2e}, largest {ev[-1]:.2e}, condition number {ev[-1] / ev[0]:.1e}, stable step below {2 / ev[-1]:.1e}")

print()
print("== gradient descent with the standard fixed step 1 / lambda_max, 2000 steps from zero ==")
for name in ("raw units", "standardised"):
    A, ev = info[name]
    eta = 1 / ev[-1]
    w = np.zeros(A.shape[1])
    for k in range(2001):
        loss, g, _ = loss_grad_hess(A, w)
        if k in (0, 10, 100, 2000):
            print(f"{name:12s} step {k:4d}: loss {loss:.4f}, gradient norm {np.linalg.norm(g):.2e}")
        w = w - eta * g

print()
print("== at the fitted model (scikit-learn, very weak penalty, standardised) ==")
Z = (X0 - X0.mean(0)) / X0.std(0)
fit = LogisticRegression(alpha=1e-6, max_iter=5000).fit(Z, y)
w_hat = np.append(fit.coef_.ravel(), fit.intercept_)
loss, g, H = loss_grad_hess(std, w_hat)
ev = np.linalg.eigvalsh(H)
print(f"loss {loss:.5f}, gradient norm {np.linalg.norm(g):.1e}")
print(f"Hessian eigenvalues: smallest {ev[0]:.2e}, largest {ev[-1]:.2e}, eigenvalues below -1e-9: {int((ev < -1e-9).sum())} of {len(ev)}")
print(f"condition number there: {ev[-1] / ev[0]:.1e}")
print("no negative curvature: a minimum, but nearly flat along one direction (smallest eigenvalue at rounding level)" if ev[0] > -1e-9 else "negative curvature: not a minimum")

print()
print("== the Hessian from nudging the gradient, as a check (standardised, at the fitted model) ==")
cols = []
for j in range(H.shape[0]):
    up, dn = w_hat.copy(), w_hat.copy()
    up[j] += 1e-5
    dn[j] -= 1e-5
    cols.append((loss_grad_hess(std, up)[1] - loss_grad_hess(std, dn)[1]) / 2e-5)
Hn = np.array(cols).T
print(f"largest entry difference between the formula and finite differences of the gradient: {np.abs(Hn - H).max():.1e}")
print(f"largest relative difference: {np.abs(Hn - H).max() / np.abs(H).max():.1e}")
```

Observed output:

```text
== curvature at w = 0, where every p is 0.5 and S = 0.25 I ==
raw units   : smallest eigenvalue 1.75e-07, largest 4.16e+05, condition number 2.4e+12, stable step below 4.8e-06
standardised: smallest eigenvalue 3.33e-05, largest 3.32e+00, condition number 1.0e+05, stable step below 6.0e-01

== gradient descent with the standard fixed step 1 / lambda_max, 2000 steps from zero ==
raw units    step    0: loss 0.6931, gradient norm 9.73e+01
raw units    step   10: loss 0.6672, gradient norm 2.46e+01
raw units    step  100: loss 0.5762, gradient norm 1.74e+01
raw units    step 2000: loss 0.3043, gradient norm 4.01e+00
standardised step    0: loss 0.6931, gradient norm 1.42e+00
standardised step   10: loss 0.1513, gradient norm 1.32e-01
standardised step  100: loss 0.0763, gradient norm 2.38e-02
standardised step 2000: loss 0.0483, gradient norm 2.86e-03

== at the fitted model (scikit-learn, very weak penalty, standardised) ==
loss 0.00492, gradient norm 2.3e-04
Hessian eigenvalues: smallest 1.02e-12, largest 2.60e-02, eigenvalues below -1e-9: 0 of 31
condition number there: 2.5e+10
no negative curvature: a minimum, but nearly flat along one direction (smallest eigenvalue at rounding level)

== the Hessian from nudging the gradient, as a check (standardised, at the fitted model) ==
largest entry difference between the formula and finite differences of the gradient: 7.8e-12
largest relative difference: 1.3e-09
```

How to read it:

- **At zero weights** the Hessian is $0.25\,X^\top X/n$. Raw units: condition number 2.4e+12 and a stable step below 4.8e-06. Standardised: 1.0e+05 and 0.60.
- **Gradient descent at $1/\lambda_{\max}$:** after 2000 steps the raw-unit run is at a loss of 0.3043 with a gradient norm of 4.01, the standardised run at 0.0483 with 2.86e-03.
- **At the fitted model** the gradient norm is 2.3e-04 and none of the 31 eigenvalues is below -1e-9: a minimum. The smallest eigenvalue, 1.0e-12, is at rounding level, so the loss is almost flat along one direction there, and the condition number is 2.5e+10 even though the features are standardised.
- **The formula against nudging the gradient:** the largest relative difference is 1.3e-09.

### Workflow 3: The Three Drills, Computed

```python
"""The three drills of this module, computed. Needs numpy only."""
import numpy as np

print("== Drill 1: f(x) = 1/2 x^T A x - b^T x + c, minimum at A^-1 b ==")
A = np.array([[3.0, 1.0, 0.0], [1.0, 2.0, 0.5], [0.0, 0.5, 1.0]])
b = np.array([1.0, -2.0, 0.5])
f = lambda x: 0.5 * x @ A @ x - b @ x
x_star = np.linalg.solve(A, b)
print(f"eigenvalues of A: {np.round(np.linalg.eigvalsh(A), 4)} (all positive, so A is positive definite)")
print(f"x* = {np.round(x_star, 4)}, gradient A x* - b = {np.abs(A @ x_star - b).max():.1e}")
rng = np.random.default_rng(0)
print(f"f(x*) = {f(x_star):.4f}; the smallest value of f over 1000 random points around x* is {min(f(x_star + rng.normal(0, 1, 3)) for _ in range(1000)):.4f}")
num = np.array([(f(x_star + 1e-5 * e) - f(x_star - 1e-5 * e)) / 2e-5 for e in np.eye(3)])
print(f"central-difference gradient at x*: {np.abs(num).max():.1e}")

print()
print("== Drill 2: f = 50 x1^2 + 0.5 x2^2 ==")
H = np.diag([100.0, 1.0])
lo, hi = 1.0, 100.0
print(f"eigenvalues {lo:g} and {hi:g}, condition number {hi / lo:g}, step limit 2 / {hi:g} = {2 / hi}")
print(f"best fixed step 2 / {hi + lo:g} = {2 / (hi + lo):.6f}, contraction (k - 1) / (k + 1) = {(hi - lo) / (hi + lo):.4f}")
for eta in (0.019, 0.02, 0.021, 2 / 101):
    x = np.array([1.0, 1.0])
    for _ in range(2000):
        x = x - eta * (H @ x)
    print(f"step {eta:.6f}: after 2000 steps |x| = {np.linalg.norm(x):.3e}")
eta = 2 / 101
x = np.array([1.0, 1.0])
for k in range(1, 100001):
    x = x - eta * (H @ x)
    if np.linalg.norm(x) < 1e-6 * np.sqrt(2):
        break
print(f"steps to shrink the distance to the minimum by 1e-6 at the best step: {k} (log 1e-6 / log 0.9802 = {np.log(1e-6) / np.log(99 / 101):.0f})")

print()
print("== Drill 3: the softmax Jacobian ==")
z = np.array([2.0, 1.0, -1.0, 0.5])
p = np.exp(z - z.max()); p /= p.sum()
J = np.diag(p) - np.outer(p, p)
print(f"p = {np.round(p, 4)}")
print(f"symmetric: {np.allclose(J, J.T)}; eigenvalues {np.round(np.linalg.eigvalsh(J), 6)}; J @ ones = {np.abs(J @ np.ones(4)).max():.1e}")
v = np.array([1.0, -2.0, 0.5, 3.0])
print(f"v^T J v = {v @ J @ v:.6f}; variance of v under p = {p @ v ** 2 - (p @ v) ** 2:.6f}")
```

Observed output:

```text
== Drill 1: f(x) = 1/2 x^T A x - b^T x + c, minimum at A^-1 b ==
eigenvalues of A: [0.7079 1.6471 3.645 ] (all positive, so A is positive definite)
x* = [ 0.9412 -1.8235  1.4118], gradient A x* - b = 2.2e-16
f(x*) = -2.6471; the smallest value of f over 1000 random points around x* is -2.6393
central-difference gradient at x*: 2.2e-11

== Drill 2: f = 50 x1^2 + 0.5 x2^2 ==
eigenvalues 1 and 100, condition number 100, step limit 2 / 100 = 0.02
best fixed step 2 / 101 = 0.019802, contraction (k - 1) / (k + 1) = 0.9802
step 0.019000: after 2000 steps |x| = 2.178e-17
step 0.020000: after 2000 steps |x| = 1.000e+00
step 0.021000: after 2000 steps |x| = 6.101e+82
step 0.019802: after 2000 steps |x| = 6.000e-18
steps to shrink the distance to the minimum by 1e-6 at the best step: 691 (log 1e-6 / log 0.9802 = 691)

== Drill 3: the softmax Jacobian ==
p = [0.6095 0.2242 0.0303 0.136 ]
symmetric: True; eigenvalues [0.       0.038606 0.163957 0.356312]; J @ ones = 2.8e-17
v^T J v = 2.396508; variance of v under p = 2.396508
```

The solutions in Section 6 use these values. In Drill 2 a step of exactly $2/\lambda_{\max} = 0.02$ neither converges nor diverges: the steep coordinate only changes sign (the distance stays 1.000e+00 after 2000 steps), and 0.021 grows to 6e+82.

---

## 5. Common Pitfalls & Anti-Patterns

### Anti-Pattern 1: Inverting the Hessian Directly in Newton's Method

Newton's optimization update requires solving the linear system $H \Delta\mathbf{x} = -\nabla f$:
$$\mathbf{x}_{t+1} = \mathbf{x}_t - H(\mathbf{x}_t)^{-1} \nabla f(\mathbf{x}_t)$$

```python
import numpy as np

H = np.array([[2.0, 0.0], [0.0, 200.0]])  # Rosenbrock's Hessian at (0, 0)
grad = np.array([-2.0, 0.0])

# DANGEROUS: Explicit Hessian inversion
# Fails when H is singular or ill-conditioned, O(n^3) ops, catastrophic numerical instability
H_inv = np.linalg.inv(H)
step = -H_inv @ grad

# PRODUCTION ROBUST: Cholesky solve with Levenberg-Marquardt (Tikhonov) damping
# A solve is cheaper and more accurate than an explicit inverse. The tiny damping only helps
# when H is positive semi-definite; for an indefinite H (a negative eigenvalue larger than the
# damping) the Cholesky fails and the fallback can return an ascent direction: add a larger
# damping until the factorisation works, or switch to a trust-region method (Module 12)
damping = 1e-4
H_damped = H + damping * np.eye(H.shape[0])
try:
    L = np.linalg.cholesky(H_damped)
    # Solve L @ y = -grad, then L.T @ step = y
    step = np.linalg.solve(L.T, np.linalg.solve(L, -grad))
except np.linalg.LinAlgError:
    # Cholesky failed: H is not positive definite. This solve is NOT a safe descent step; raise the damping instead
    step = np.linalg.solve(H_damped, -grad)
```

### Anti-Pattern 2: Finite Difference Epsilon Selection (Truncation vs Cancellation)

Approximating derivatives numerically requires balancing **truncation error** ($\mathcal{O}(h)$ or $\mathcal{O}(h^2)$) and **floating-point cancellation error** ($\mathcal{O}(\epsilon_{\text{mach}} / h)$).

| Formula | Truncation Error | Optimal Step Size $h^*$ (Float64, $\epsilon \approx 10^{-16}$) | Failure if $h$ too small ($10^{-18}$) | Failure if $h$ too large ($10^{-2}$) |
| :--- | :--- | :--- | :--- | :--- |
| **Forward Difference** $\frac{f(x+h) - f(x)}{h}$ | $\mathcal{O}(h)$ | $h \approx \sqrt{\epsilon_{\text{mach}}} \approx 10^{-8}$ | Swamped by catastrophic cancellation (returns 0 or garbage) | Dominated by linear truncation error |
| **Central Difference** $\frac{f(x+h) - f(x-h)}{2h}$ | $\mathcal{O}(h^2)$ | $h \approx \epsilon_{\text{mach}}^{1/3} \approx 10^{-5.5}$ | Subtractive cancellation | Quadratic truncation error |
| **Central Hessian** $\frac{f(x+h) - 2f(x) + f(x-h)}{h^2}$ | $\mathcal{O}(h^2)$ | $h \approx \epsilon_{\text{mach}}^{1/4} \approx 10^{-4}$ | Division by $h^2 \to 0$ explodes error violently | Curvature over-smoothed |

### Anti-Pattern 3: Assuming $\nabla f = 0$ Implies a Local Minimum

In high-dimensional non-convex optimization (e.g., deep neural networks), a zero gradient is weak evidence of a minimum. The argument of Dauphin et al. (2014) is a heuristic from random-matrix models: if the signs of the $n$ Hessian eigenvalues at a critical point behaved like independent coin flips, the chance that all of them are positive would be $2^{-n}$, so most critical points would be **saddle points**. Real networks are not random matrices, so treat this as the reason to check the Hessian, not as a measurement.

```python
import numpy as np

H = np.array([[-38.0, 0.0], [0.0, 200.0]])  # Rosenbrock's Hessian at (0, 0.1)
grad = np.array([1e-7, 0.0])  # a solver stopped here because the gradient is tiny

# DANGEROUS: Checking only gradient norm to claim convergence
if np.linalg.norm(grad) < 1e-5:
    print("Found minimum!")  # WRONG: Could be a saddle point or local maximum!

# PRODUCTION ROBUST: Spectral check on Hessian eigenvalues
if np.linalg.norm(grad) < 1e-5:
    min_eig = np.min(np.linalg.eigvalsh(H))
    if min_eig > 1e-6:
        print("Verified strict local minimum (H is strictly positive definite)")
    elif min_eig < -1e-6:
        print(f"Stuck at saddle point! Minimum eigenvalue = {min_eig:.4e}")
        # Perturb along the negative eigenvector to escape saddle point!
```

---

## 6. Self-Check & Exercises

### Conceptual and Calculation Drills

The computed answers to all three drills are in Workflow 3 of Section 4.

#### Drill 1: The General Quadratic Form
Consider the quadratic function $f: \mathbb{R}^n \to \mathbb{R}$:
$$f(\mathbf{x}) = \frac{1}{2} \mathbf{x}^\top A \mathbf{x} - \mathbf{b}^\top \mathbf{x} + c$$
where $A \in \mathbb{R}^{n \times n}$ is a symmetric matrix, $\mathbf{b} \in \mathbb{R}^n$, and $c \in \mathbb{R}$.
1. Compute the analytical gradient $\nabla f(\mathbf{x})$.
2. Compute the analytical Hessian $H(\mathbf{x})$.
3. Determine the necessary and sufficient conditions for $f$ to have a unique global minimum, and find its closed-form coordinate.

<details><summary>Detailed Solution</summary>

**Part 1: Gradient**
Using multivariable matrix calculus identities:
$$\frac{\partial}{\partial \mathbf{x}} (\mathbf{x}^\top A \mathbf{x}) = (A + A^\top)\mathbf{x} = 2A\mathbf{x} \quad (\text{since } A = A^\top)$$
$$\frac{\partial}{\partial \mathbf{x}} (\mathbf{b}^\top \mathbf{x}) = \mathbf{b}$$
Therefore:
$$\nabla f(\mathbf{x}) = \frac{1}{2}(2A\mathbf{x}) - \mathbf{b} = A\mathbf{x} - \mathbf{b}$$

**Part 2: Hessian**
Differentiating $\nabla f(\mathbf{x}) = A\mathbf{x} - \mathbf{b}$ with respect to $\mathbf{x}$:
$$H(\mathbf{x}) = \nabla^2 f(\mathbf{x}) = A$$
The Hessian is constant everywhere and identical to the matrix $A$.

**Part 3: Unique Global Minimum**
For a stationary point, $\nabla f(\mathbf{x}^*) = \mathbf{0} \implies A\mathbf{x}^* = \mathbf{b}$.
For $f$ to have a unique global minimum:
1. $A$ must be invertible (to ensure a unique solution $\mathbf{x}^* = A^{-1}\mathbf{b}$).
2. $H(\mathbf{x}) = A$ must be strictly **Positive Definite** ($A \succ 0$, meaning all eigenvalues $\lambda_i(A) > 0$).
When $A \succ 0$, $f$ is strictly convex, and the unique global minimum is $\mathbf{x}^* = A^{-1}\mathbf{b}$.

</details>

---

#### Drill 2: Calculating Maximum Learning Rate for Convergence
Given the 2D quadratic function:
$$f(x_1, x_2) = 50 x_1^2 + 0.5 x_2^2$$
1. Write down the Hessian matrix and its eigenvalues.
2. What is the condition number $\kappa(H)$?
3. Calculate the theoretical maximum learning rate $\eta_{\max}$ for gradient descent such that the algorithm does not diverge.
4. Calculate the optimal learning rate $\eta^*$ that maximizes the convergence rate along both dimensions simultaneously.

<details><summary>Detailed Solution</summary>

**Part 1: Hessian and Eigenvalues**
$$H = \begin{bmatrix} \frac{\partial^2 f}{\partial x_1^2} & \frac{\partial^2 f}{\partial x_1 \partial x_2} \\ \frac{\partial^2 f}{\partial x_2 \partial x_1} & \frac{\partial^2 f}{\partial x_2^2} \end{bmatrix} = \begin{bmatrix} 100 & 0 \\ 0 & 1 \end{bmatrix}$$
Since $H$ is diagonal, the eigenvalues are simply the diagonal entries:
$$\lambda_1 = \lambda_{\max} = 100, \qquad \lambda_2 = \lambda_{\min} = 1$$

**Part 2: Condition Number**
$$\kappa(H) = \frac{\lambda_{\max}}{\lambda_{\min}} = \frac{100}{1} = 100$$

**Part 3: Maximum Learning Rate**
The gradient descent iteration along axis $i$ is:
$$x_{i, t+1} = x_{i, t} - \eta \lambda_i x_{i, t} = (1 - \eta \lambda_i) x_{i, t}$$
For convergence without divergence, the multiplier must satisfy $|1 - \eta \lambda_i| < 1$ for all $i$:
$$-1 < 1 - \eta \lambda_{\max} < 1 \implies \eta < \frac{2}{\lambda_{\max}} = \frac{2}{100} = 0.02$$
If $\eta > 0.02$, oscillations along $x_1$ explode exponentially to $\pm \infty$; at exactly $\eta = 0.02$ the multiplier is $-1$ and $x_1$ flips sign for ever without shrinking (Workflow 3 shows both).

**Part 4: Optimal Learning Rate**
The optimal step size balancing the contraction factors $|1 - \eta \lambda_{\max}|$ and $|1 - \eta \lambda_{\min}|$ is:
$$\eta^* = \frac{2}{\lambda_{\max} + \lambda_{\min}} = \frac{2}{100 + 1} = \frac{2}{101} \approx 0.019802$$
At this learning rate, the contraction per step is:
$$\rho = \frac{\kappa - 1}{\kappa + 1} = \frac{100 - 1}{100 + 1} = \frac{99}{101} \approx 0.9802$$
The error decreases by only $\sim 2\%$ per iteration!

</details>

---

#### Drill 3: Jacobian of the Softmax Function
The Softmax function $\mathbf{p} = \text{softmax}(\mathbf{z}) \in \mathbb{R}^K$ for input logits $\mathbf{z} \in \mathbb{R}^K$ is:
$$p_i = \frac{e^{z_i}}{\sum_{k=1}^K e^{z_k}}$$
1. Derive the partial derivative $\frac{\partial p_i}{\partial z_j}$ for both $i = j$ and $i \ne j$.
2. Express the entire $K \times K$ Jacobian matrix $J = \frac{\partial \mathbf{p}}{\partial \mathbf{z}}$ in compact vector/matrix notation.
3. Prove that $J$ is symmetric and positive semi-definite, and identify its null space.

<details><summary>Detailed Solution</summary>

**Part 1: Component-wise Derivative**
Let $S = \sum_{k=1}^K e^{z_k}$. Then $p_i = \frac{e^{z_i}}{S}$.
Using the quotient rule $\frac{\partial}{\partial z_j} \left(\frac{u}{v}\right) = \frac{u'v - uv'}{v^2}$:

- **Case 1: $i = j$**
  $$\frac{\partial p_i}{\partial z_i} = \frac{e^{z_i} S - e^{z_i} e^{z_i}}{S^2} = \frac{e^{z_i}}{S} - \left(\frac{e^{z_i}}{S}\right)^2 = p_i - p_i^2 = p_i(1 - p_i)$$

- **Case 2: $i \ne j$**
  $$\frac{\partial p_i}{\partial z_j} = \frac{0 \cdot S - e^{z_i} e^{z_j}}{S^2} = -\frac{e^{z_i}}{S} \frac{e^{z_j}}{S} = -p_i p_j$$

Combining both cases using the Kronecker delta $\delta_{ij}$:
$$\frac{\partial p_i}{\partial z_j} = p_i (\delta_{ij} - p_j)$$

**Part 2: Compact Matrix Notation**
Notice that the diagonal entries are $p_i - p_i^2$ and off-diagonal entries are $-p_i p_j$.
In vector notation:
$$J = \text{diag}(\mathbf{p}) - \mathbf{p} \mathbf{p}^\top$$
where $\text{diag}(\mathbf{p})$ is a diagonal matrix with probabilities along the diagonal, and $\mathbf{p}\mathbf{p}^\top$ is the outer product of $\mathbf{p}$ with itself.

**Part 3: Symmetry, PSD, and Null Space**
- **Symmetry:** Both $\text{diag}(\mathbf{p})$ and $\mathbf{p}\mathbf{p}^\top$ are symmetric, so $J = J^\top$.
- **PSD Proof:** For any vector $\mathbf{v} \in \mathbb{R}^K$:
  $$\mathbf{v}^\top J \mathbf{v} = \mathbf{v}^\top \text{diag}(\mathbf{p}) \mathbf{v} - \mathbf{v}^\top (\mathbf{p}\mathbf{p}^\top) \mathbf{v} = \sum_{i=1}^K p_i v_i^2 - \left(\sum_{i=1}^K p_i v_i\right)^2$$
  Notice that $\sum_{i=1}^K p_i = 1$ and $p_i \ge 0$, so $\sum_{i=1}^K p_i v_i = \mathbb{E}_p[V]$ and $\sum_{i=1}^K p_i v_i^2 = \mathbb{E}_p[V^2]$.
  Therefore:
  $$\mathbf{v}^\top J \mathbf{v} = \mathbb{E}_p[V^2] - (\mathbb{E}_p[V])^2 = \text{Var}_p(V) \ge 0$$
  Since variance is non-negative, $\mathbf{v}^\top J \mathbf{v} \ge 0$ for all $\mathbf{v}$, proving $J \succeq 0$.
- **Null Space:** When is variance zero? When $V$ is constant, i.e., $\mathbf{v} = c \mathbf{1}$ for any scalar $c$.
  Check: $J \mathbf{1} = \text{diag}(\mathbf{p})\mathbf{1} - \mathbf{p}(\mathbf{p}^\top \mathbf{1}) = \mathbf{p} - \mathbf{p}(1) = \mathbf{0}$.
  The all-ones vector $\mathbf{1}$ spans the 1-dimensional null space of $J$. This reflects the shift-invariance of Softmax: $\text{softmax}(\mathbf{z} + c\mathbf{1}) = \text{softmax}(\mathbf{z})$.

</details>

---

## 7. Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: Your training loss falls fast for 50 steps and then crawls. The gradient norm is small. Are you at a minimum?</strong></summary>

Not necessarily. A small gradient is also what a saddle or a flat valley floor gives. Check the Hessian: a negative eigenvalue means a saddle (Rosenbrock at $(0, 0.1)$ has eigenvalues -38 and 200), and a huge ratio of eigenvalues means a thin valley (2,508 at Rosenbrock's minimum; 2.5e+10 at the fitted breast cancer model). Workflow 2's fitted model has a smallest eigenvalue of 1.0e-12 and is still a minimum, nearly flat in one direction.

</details>

<details><summary><strong>Checkpoint 2: A logistic regression diverges at a step that works on another data set. What do you check first?</strong></summary>

The units of the features. The stable step is $2/\lambda_{\max}$, and $\lambda_{\max}$ grows with the mean square of the largest feature: for the breast cancer data it is 4.16e+05 in raw units (stable step below 4.8e-06) and 3.32 standardised (below 0.60).

</details>

<details><summary><strong>Checkpoint 3: You standardised your features and the condition number is still 1.0e+05. Is something wrong?</strong></summary>

Not necessarily: standardising removes units, not correlation. Radius, perimeter and area of a tumour move together, and four of the tumours already had a condition number of 200 after standardising for that reason. Decorrelate (PCA), drop a column, or add a penalty.

</details>

### Checkpoint Quiz

1. What are the gradient, the Jacobian and the Hessian of $f: \mathbb{R}^n \to \mathbb{R}$ and of $F: \mathbb{R}^n \to \mathbb{R}^m$ (shapes included)?
2. What is the Hessian of the least-squares loss $\frac{1}{2n}\lVert Xw - y\rVert^2$, and why does it not depend on $w$ or $y$?
3. State the stability condition of gradient descent on a quadratic with Hessian $H$, and what happens at exactly the limit.
4. From the signs of the eigenvalues of $H$, classify a point where $\nabla f = 0$.
5. In the Build It Up, why did a step of 1.06 survive almost a thousand steps?
6. Why is the Hessian of logistic regression positive semi-definite, and why is that not enough to make gradient descent fast?

<details><summary>Answers</summary>

1. The gradient is the $n$-vector of partial derivatives; the Jacobian of $F$ is the $m \times n$ matrix of them (a row per output); the Hessian is the $n \times n$ symmetric matrix of second partials of a scalar function.
2. $H = X^\top X/n$: the loss is quadratic in $w$, so its second derivative is constant, and $y$ only enters the linear term.
3. $\eta < 2/\lambda_{\max}$. At exactly $2/\lambda_{\max}$ the coordinate along the steepest direction flips sign each step and neither shrinks nor grows (Drill 2: the distance stayed 1.000e+00).
4. All eigenvalues positive: minimum. All negative: maximum. Both signs: saddle. Some zero and the rest positive: flat in some direction, so the second-order test is inconclusive.
5. The step is 1.06 against a limit of 1.052, so the unstable part of the error grows by only about 1.5% per step from a tiny start; it takes 996 steps to dominate.
6. $H = X^\top S X/n$ with $S$ diagonal and positive, so $z^\top H z$ is a weighted sum of squares. Convexity says where the minimum is, not how steep the walls are: the condition number was still 1.0e+05 after standardising.

</details>

---

## 8. Interview practice

> [!interview]
> Your training loss stalls and the gradient norm is tiny. How do you tell a minimum from a saddle or a plateau?

<details><summary>What a strong answer covers</summary>

- Look at the Hessian's eigenvalues (or the smallest one, by a Lanczos method on large models): all positive means a minimum, mixed signs a saddle, near-zero a flat direction.
- Cite the argument that in high dimensions saddles and plateaus are the more common obstacle (Dauphin et al., 2014), and say it is an argument from models, not a proof for your network.
- Mention the cheap checks first: the learning rate, the feature scaling, and whether the validation loss is still moving.

</details>

> [!interview]
> Why does standardising features make gradient descent faster?

<details><summary>What a strong answer covers</summary>

- The Hessian of a least-squares or logistic loss is $X^\top (\cdot) X / n$, whose diagonal is the mean square of each feature, so units set curvature.
- Quote the measurement: 2.4e+12 raw against 1.0e+05 standardised for the breast cancer logistic regression, and a stable step of 4.8e-06 against 0.60.
- Say what it does not fix: correlated features (the 1.0e+05 that is left).

</details>

> [!interview]
> What is the largest learning rate for gradient descent on a quadratic, and what is the best?

<details><summary>What a strong answer covers</summary>

- Largest: $2/\lambda_{\max}$; best fixed step: $2/(\lambda_{\max} + \lambda_{\min})$, with a contraction of $(\kappa - 1)/(\kappa + 1)$ per step.
- Example: eigenvalues 100 and 1 give 0.02, 2/101 and 0.9802, and 691 steps to shrink the error a million times.
- Newton's method removes the dependence on $\kappa$ for a quadratic (one step) at the price of solving a linear system.

</details>

## Further Reading and Sources

- [Rosenbrock, "An Automatic Method for Finding the Greatest or Least Value of a Function", The Computer Journal 3(3), 1960](https://doi.org/10.1093/comjnl/3.3.175) — the origin of the test function of Section 4.
- [Dauphin et al., "Identifying and attacking the saddle point problem in high-dimensional non-convex optimization" (2014)](https://arxiv.org/abs/1406.2572) — the saddle-point argument quoted in Why This Matters.
- [SciPy: `scipy.optimize.rosen`](https://docs.scipy.org/doc/scipy/reference/generated/scipy.optimize.rosen.html) — the function with its gradient and Hessian helpers.
- [Boyd and Vandenberghe, Convex Optimization](https://web.stanford.edu/~boyd/cvxbook/) — convex sets and functions, the second-order condition, and the analysis of gradient descent on quadratics.
- [scikit-learn: breast cancer dataset](https://scikit-learn.org/stable/datasets/toy_dataset.html#breast-cancer-dataset) and the [UCI page for Breast Cancer Wisconsin (Diagnostic)](https://archive.ics.uci.edu/dataset/17/breast+cancer+wisconsin+diagnostic) — the data of the Build It Up and Workflow 2.
- [Stanford CS231n: Optimization 1](https://cs231n.github.io/optimization-1/) — gradient descent and step size as it is taught for neural networks.

## Cheat Sheet

> [!cheatsheet] Gradients, Jacobians and Hessians
> ### The moves
> - Gradient of a scalar loss: an $n$-vector; Jacobian of $F: \mathbb{R}^n \to \mathbb{R}^m$: an $m \times n$ matrix; Hessian: $n \times n$, symmetric.
> - Least squares: $\nabla f = X^\top(Xw - y)/n$, $H = X^\top X/n$. Logistic: $H = X^\top S X/n$ with $S = \operatorname{diag}(p(1-p))$.
> - `np.linalg.eigvalsh(H)` gives the eigenvalues of a symmetric matrix; the signs classify a stationary point.
> - Newton: solve $H\,\Delta = -\nabla f$ with `np.linalg.solve`, do not invert.
> - Hessian by finite differences: nudge the gradient, $(\nabla f(w + h e_j) - \nabla f(w - h e_j))/2h$.
>
> ### Decide
> - Largest safe fixed step: $2/\lambda_{\max}$. Best fixed step: $2/(\lambda_{\max} + \lambda_{\min})$.
> - Steps needed scale with $\kappa$: contraction $(\kappa - 1)/(\kappa + 1)$ per step.
> - Gradient zero and eigenvalues of both signs: saddle. Zero eigenvalue: second-order test inconclusive.
> - Features in different units: standardise first, then look at what correlation is left.
>
> ### Numbers worth remembering
> - Four tumours: eigenvalues 0.0095 and 1.9005, $\kappa$ 200, step limit 1.052.
> - Same tumours in their own units: $\kappa$ 83,262, step limit 2.4e-04.
> - Rosenbrock at $(1, 1)$: eigenvalues 0.3994 and 1001.6, $\kappa$ 2,508; at $(0, 0.1)$: -38 and 200, a saddle.
> - Breast cancer logistic regression at zero: $\kappa$ 2.4e+12 raw, 1.0e+05 standardised.
> - Eigenvalues 100 and 1: limit 0.02, best 2/101, 0.9802 per step, 691 steps for a 1e-6 shrink.
>
> ### Traps
> - A small gradient norm does not mean a minimum.
> - A step just above the limit can look fine for hundreds of steps (1.06 diverged at step 996).
> - Exactly at the limit nothing diverges and nothing converges.
> - Standardising does not remove correlation: $\kappa$ was still 1.0e+05.
> - A smallest eigenvalue near 1e-12 means almost flat, not a clean strict minimum.
>
> ### Before you ship
> - [ ] Standardise features, then print the largest and smallest Hessian eigenvalues.
> - [ ] Set the step from $2/\lambda_{\max}$ (or a safe fraction), not by trial.
> - [ ] Before saying "converged", check the gradient norm and the sign of the smallest eigenvalue.
> - [ ] Solve with Cholesky or `solve`, never `inv`.

## Next

Continue to **[Module 05: Gradient Descent: Batch, SGD, Momentum, and Adam](../05-gradient-descent-sgd-momentum-and-adam/README.md)**, which turns the step-size limits of this module into optimisers that cope with narrow valleys.
