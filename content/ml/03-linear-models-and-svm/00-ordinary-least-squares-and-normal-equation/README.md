# Module 00: Ordinary Least Squares and the Normal Equation

> **Prerequisites:** [Track 02, Module 09: Capstone: Gradient Descent Optimizer from Scratch](../../02-math-for-machine-learning/09-capstone-gradient-descent-from-scratch/README.md)  
> **Estimated Reading Time:** 65 minutes  
> **Target Audience:** Learners who want to know what "fit a line" really computes and when to trust it: data scientists and ML engineers building their first models, and backend engineers who will ship a linear model

> [!TIP]
> **The Golden Rule of Ordinary Least Squares:** **Plot the data before you trust the line, and never get the line by inverting $X^T X$.** A fitted line comes with a few numbers (slope, intercept, $R^2$) that look identical for very different data, so the picture is part of the method. And the textbook formula $w = (X^T X)^{-1} X^T y$ squares the condition number of the problem: solve the least-squares problem with a QR factorisation or the SVD (`np.linalg.lstsq` does) and scale your columns first.

---

## Why This Matters

A straight line through points is the most used model in data science, and the model that almost every other model is built from: the linear layer of a neural network, a logistic regression (solved by repeated weighted least squares) and the leaves of a boosted regression tree (each a mean, the least-squares fit of a constant) are all built from it. It is also the one model you can solve exactly, with a formula, so it is where you learn what "fitting" means. Two real episodes show the two halves of the Golden Rule.

**Four datasets, one line (Anscombe, 1973).** The statistician Francis Anscombe published four small datasets of eleven points each in *The American Statistician*, in a paper titled "Graphs in Statistical Analysis". In all four the mean of $x$ is 9 and the mean of $y$ is 7.50; in all four the least-squares line is $y = 3.00 + 0.50x$ and $R^2 = 0.67$. The program in section 1 recomputes this from the numbers, and the picture shows what the summary hides:

![Four scatter plots with the same least-squares line, y = 3.00 + 0.50x. The first is a noisy line, the second a curve, the third a line with one outlier, and in the fourth a single point at x = 19 decides the slope.](images/anscombe-quartet.svg)

*Anscombe's quartet. The fitted line, the slope, the intercept and $R^2$ are the same in every panel; the stories are not.*

Only the first panel is a good use of a straight line. The second is a curve, in the third one outlier tilts the line, and in the fourth all the evidence for a slope is a single point at $x = 19$: take it away and there is no slope to find. A model summary cannot tell these apart. A plot, in seconds, can.

**A textbook formula that loses its digits (Longley, 1967; Wampler, 1970; NIST).** In 1967 J. W. Longley published a test of the least-squares programs of his day on a small economic dataset: 16 years of US employment figures and six predictors (the GNP deflator, GNP, unemployment, the size of the armed forces, the population and the year) that all rise together. Wampler published a similar report in 1970. Both problems are still used to test the numerical accuracy of regression software: the US National Institute of Standards and Technology (NIST) keeps the Longley data, and Wampler's polynomial problems, in its Statistical Reference Datasets with the correct answers certified to 15 digits, and labels both "higher level of difficulty". Section 5 runs them: the formula in every textbook, solved in the textbook way, returns an answer that agrees with the certified one to only 7 digits out of 16 on Longley, and to none at all on a harder polynomial of the same family; a QR factorisation keeps 13 digits on Longley and about 6 on that polynomial.

What you will be able to do after this module:

- Compute a least-squares line by hand, from the formula, from the normal equations and with NumPy, and explain why all four agree.
- Explain the fit three ways: as the bottom of a bowl of squared errors, as a projection in $n$ dimensions, and as the best linear unbiased estimator (Gauss-Markov).
- Read a residual plot and a leverage value, and say which assumption a fit has broken.
- Choose a solver, and know how many digits of a fit you can trust.

---

## 1. Build It Up: From Five Points to the Normal Equation

### 1.1 By Hand: Five Points

Take five points: $(1, 2), (2, 3), (3, 5), (4, 4), (5, 6)$. A line has the form $\hat{y} = b + m x$, with a **slope** $m$ and an **intercept** $b$. A *residual* is what the line misses at a point, $e_i = y_i - \hat{y}_i$. The line of least squares is the one that makes the **residual sum of squares** $\text{RSS} = \sum_i e_i^2$ as small as it can be.

The recipe is short. Find the two means, $\bar{x} = 3$ and $\bar{y} = 4$. Measure every point from the means. Then:

| $x$ | $y$ | $x - \bar{x}$ | $y - \bar{y}$ | $(x - \bar{x})(y - \bar{y})$ | $(x - \bar{x})^2$ |
| :---: | :---: | :---: | :---: | :---: | :---: |
| 1 | 2 | −2 | −2 | 4 | 4 |
| 2 | 3 | −1 | −1 | 1 | 1 |
| 3 | 5 | 0 | 1 | 0 | 0 |
| 4 | 4 | 1 | 0 | 0 | 1 |
| 5 | 6 | 2 | 2 | 4 | 4 |
| | | | **sum** | $S_{xy} = 9$ | $S_{xx} = 10$ |

$$m = \frac{S_{xy}}{S_{xx}} = \frac{9}{10} = 0.9, \qquad b = \bar{y} - m\,\bar{x} = 4 - 0.9 \times 3 = 1.3$$

The line is $\hat{y} = 1.3 + 0.9x$. Its predictions are 2.2, 3.1, 4.0, 4.9, 5.8, so the residuals are $-0.2, -0.1, 1.0, -0.9, 0.2$. They add up to exactly 0, the weighted sum $\sum x_i e_i$ is also 0 (try it: $-0.2 - 0.2 + 3.0 - 3.6 + 1.0$), $\text{RSS} = 0.04 + 0.01 + 1.00 + 0.81 + 0.04 = 1.90$, and $R^2 = 1 - \text{RSS}/\sum(y - \bar{y})^2 = 1 - 1.9/10 = 0.81$. Those two zeros are not luck; they are the whole theory, and sections 2 and 3 show why.

### 1.2 The Slow Way: Try Lines

Why this recipe? Treat the slope and the intercept as two dials and the RSS as the score. Any line has a score, so you could search: try a guess such as $m = 0.3, b = 2.6$ (RSS 6.8), try a neighbour, keep the better one. Plotted over every pair of dials, the RSS is a **bowl**, a smooth tilted valley with one lowest point:

![Contour plot of the residual sum of squares for every slope and intercept through the five points. The contours form a tilted oval valley with its bottom at slope 0.9 and intercept 1.3, where the RSS is 1.9. A guessed line, slope 0.3 and intercept 2.6, sits higher up the bowl with an RSS of 6.8.](images/squared-error-bowl.svg)

*The RSS of every line through the five points. Least squares is the bottom of the bowl; a search would walk down to it, and calculus gets there in one step.*

Squaring the errors is a choice with three reasons behind it: it makes the score smooth, so calculus works; it punishes one big miss more than several small ones; and when the noise is bell-shaped, the line that minimises the squares is also the most likely one ([Module 02.07, maximum likelihood](../../02-math-for-machine-learning/07-maximum-likelihood-and-map-estimation/README.md)). The tilt of the valley is worth noticing: the slope and the intercept are not independent dials, because a steeper line needs a lower intercept to stay near the middle of the points. That coupling returns in section 5 as the reason fits go wrong.

<!-- play: ols-fit-lab -->

### 1.3 One Change: Let Calculus Find the Bottom

At the bottom of a smooth bowl the slope is flat in every direction. Write $\text{RSS}(m, b) = \sum_i (y_i - b - m x_i)^2$ and set both partial derivatives to zero:

$$\frac{\partial\, \text{RSS}}{\partial b} = -2\sum_i (y_i - b - m x_i) = 0, \qquad \frac{\partial\, \text{RSS}}{\partial m} = -2\sum_i x_i\,(y_i - b - m x_i) = 0$$

The first says that the residuals sum to zero, which gives $b = \bar{y} - m\bar{x}$: **the line passes through the centre of the data**, the point $(\bar{x}, \bar{y})$. The second says that the residuals are uncorrelated with $x$. Substituting the first into the second and tidying gives $m = S_{xy}/S_{xx}$, the formula of section 1.1. These two equations are the **normal equations** for one feature. Notice that they were found by asking what must be true of the residuals, not by searching.

### 1.4 Run It

The program below is the recipe in code: the formula, the residual checks, Anscombe's four datasets, and finally the two equations above solved as a 2 by 2 system. It uses only the standard library, so it runs in the page.

```python
"""Least squares: by hand, by formula, and on Anscombe's four datasets.

Standard library only, so it runs in the page.
"""


def fit_line(xs, ys):
    """The least-squares line: slope = Sxy / Sxx, intercept = mean(y) - slope * mean(x)."""
    n = len(xs)
    mean_x = sum(xs) / n
    mean_y = sum(ys) / n
    sxx = sum((x - mean_x) ** 2 for x in xs)
    sxy = sum((x - mean_x) * (y - mean_y) for x, y in zip(xs, ys))
    slope = sxy / sxx
    return slope, mean_y - slope * mean_x


def report(xs, ys):
    """Fit the line, then measure what is left: residuals, their squared total (RSS) and R squared."""
    slope, intercept = fit_line(xs, ys)
    residuals = [y - (intercept + slope * x) for x, y in zip(xs, ys)]
    rss = sum(e * e for e in residuals)
    mean_y = sum(ys) / len(ys)
    total = sum((y - mean_y) ** 2 for y in ys)
    return slope, intercept, residuals, rss, 1 - rss / total


def clean(value):
    """A tiny leftover such as -3e-16 is zero: print it as 0.00, not -0.00."""
    return round(value, 6) + 0.0


# 1. Five points, the way you would do it on paper.
xs = [1, 2, 3, 4, 5]
ys = [2, 3, 5, 4, 6]
slope, intercept, residuals, rss, r2 = report(xs, ys)
print(f"five points: slope {slope:.2f}, intercept {intercept:.2f}, RSS {rss:.2f}, R2 {r2:.2f}")
print("residuals:", [round(e, 2) for e in residuals])
print(f"sum of residuals {clean(sum(residuals)):.2f}, sum of x * residual {clean(sum(x * e for x, e in zip(xs, residuals))):.2f}")

# 2. Anscombe's quartet (Anscombe 1973): four datasets, one line.
x_common = [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5]
quartet = {
    "I": (x_common, [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68]),
    "II": (x_common, [9.14, 8.14, 8.74, 8.77, 9.26, 8.10, 6.13, 3.10, 9.13, 7.26, 4.74]),
    "III": (x_common, [7.46, 6.77, 12.74, 7.11, 7.81, 8.84, 6.08, 5.39, 8.15, 6.42, 5.73]),
    "IV": ([8, 8, 8, 8, 8, 8, 8, 19, 8, 8, 8], [6.58, 5.76, 7.71, 8.84, 8.47, 7.04, 5.25, 12.50, 5.56, 7.91, 6.89]),
}
print()
print("set   slope  intercept   RSS    R2")
for name, (qx, qy) in quartet.items():
    slope, intercept, _, rss, r2 = report(qx, qy)
    print(f"{name:<4} {slope:6.2f} {intercept:9.2f} {rss:7.2f} {r2:5.2f}")

# 3. The same fit as the normal equations: solve (X'X) w = X'y, with X = [1, x]. For two columns that is a 2 by 2 system.
qx, qy = quartet["I"]
n = len(qx)
a, b, d = n, sum(qx), sum(x * x for x in qx)  # X'X = [[a, b], [b, d]]
p, q = sum(qy), sum(x * y for x, y in zip(qx, qy))  # X'y = [p, q]
det = a * d - b * b
intercept = (d * p - b * q) / det
slope = (a * q - b * p) / det
print()
print(f"X'X = [[{a}, {b}], [{b}, {d}]]   X'y = [{p:.2f}, {q:.2f}]")
print(f"solving it gives intercept {intercept:.2f} and slope {slope:.2f}: the same line")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
five points: slope 0.90, intercept 1.30, RSS 1.90, R2 0.81
residuals: [-0.2, -0.1, 1.0, -0.9, 0.2]
sum of residuals 0.00, sum of x * residual 0.00

set   slope  intercept   RSS    R2
I      0.50      3.00   13.76  0.67
II     0.50      3.00   13.78  0.67
III    0.50      3.00   13.76  0.67
IV     0.50      3.00   13.74  0.67

X'X = [[11, 99], [99, 1001]]   X'y = [82.51, 797.60]
solving it gives intercept 3.00 and slope 0.50: the same line
```

What to notice:

- **Five points, the numbers of section 1.1:** slope 0.90, intercept 1.30, RSS 1.90, $R^2$ 0.81, residuals $-0.2, -0.1, 1.0, -0.9, 0.2$, and both sums are 0.00.
- **Four datasets, one answer.** Slope 0.50, intercept 3.00 and $R^2$ 0.67 for all four of Anscombe's sets. Even the RSS agrees to within 0.04 (13.74 to 13.78).
- **The normal equations are a small linear system.** With a column of ones and a column of $x$, $X^T X = \begin{bmatrix} 11 & 99 \\ 99 & 1001 \end{bmatrix}$ (the count, the sum of $x$ and the sum of $x^2$) and $X^T y = [82.51, 797.60]$. Solving it returns the same intercept and slope as the formula.

### 1.5 From One Feature to Many

With a column of ones and $d - 1$ features the same two ideas give one equation, the **normal equation**:

$$X^T X\, w = X^T y$$

Here $X$ is the $n \times d$ matrix of inputs (a first column of ones for the intercept), $y$ is the vector of targets and $w$ the $d$ weights. It is $d$ equations in $d$ unknowns, and the 2 by 2 system in the program is the smallest case. The next two sections say why it is true, first as a picture of what the residuals must look like, then as a proof; section 5 says how to solve it without losing your digits.

---

## 2. The Geometry: OLS Is a Projection

To understand Ordinary Least Squares, one must abandon the 2D view of "fitting a line through scattered dots" and adopt the high-dimensional linear algebra perspective: **OLS is the orthogonal projection of a target vector onto a subspace.**

### The Vector Space Framing

Consider an observational dataset with $n$ samples and $d$ features, arranged as a design matrix $X \in \mathbb{R}^{n \times d}$ and an observed target vector $y \in \mathbb{R}^n$:

$$X = \begin{bmatrix} | & | & & | \\ x_1 & x_2 & \dots & x_d \\ | & | & & | \end{bmatrix}, \quad y = \begin{bmatrix} y_1 \\ y_2 \\ \vdots \\ y_n \end{bmatrix}$$

In typical production applications, the sample count far exceeds the feature count ($n \gg d$). Therefore:
- The target vector $y$ lives in an $n$-dimensional Euclidean space $\mathbb{R}^n$.
- The columns of $X$ ($x_1, x_2, \dots, x_d$) are $d$ individual vectors living in that same $n$-dimensional space $\mathbb{R}^n$.
- Any linear prediction $\hat{y} = Xw = w_1 x_1 + w_2 x_2 + \dots + w_d x_d$ is a linear combination of the column vectors of $X$.
- The set of all possible predictions forms a $d$-dimensional hyperplane (subspace) embedded inside $\mathbb{R}^n$, formally known as the **column space** or range of $X$, denoted $\text{Col}(X)$.

Because real-world data contains stochastic noise or unmeasured physical variables, the true observed target vector $y$ almost never lies perfectly inside $\text{Col}(X)$. It hovers somewhere in $\mathbb{R}^n$ outside the subspace. 

Our engineering goal is to find the point $\hat{y} \in \text{Col}(X)$ that is closest in Euclidean distance to $y$. The shortest vector connecting an external point to a flat subspace is the perpendicular (orthogonal) drop.

**Step 1: Span the column space**

```mermaid
flowchart TD
    X1["Column x_1"] --> Col["Col(X) = span(x_1, ..., x_d)"]
    X2["Column x_2"] --> Col
    Col --> Fit["Predictions lie in Col(X)\nAmbient space: R^n"]
```

**Step 2: Project the target**

```mermaid
flowchart TD
    Y["Target y in R^n"] -->|"Projection P"| YHat["Prediction\ny_hat = X * w"]
    Y --> E["Residual e = y - y_hat"]
    YHat -.->|"e perpendicular to Col(X)"| E
```

### Orthogonality and the Residual

The difference between the actual vector $y$ and our prediction $\hat{y}$ is the **residual error vector** $e$:

$$e = y - \hat{y} = y - Xw$$

For the Euclidean length $\|e\|_2$ to be minimal, $e$ must be orthogonal (perpendicular) to every single column vector $x_j$ spanning $\text{Col}(X)$:

$$\langle x_j, e \rangle = x_j^T (y - Xw) = 0 \quad \text{for all } j \in \{1, 2, \dots, d\}$$

Stacking these $d$ individual inner products into a single matrix equation yields the fundamental relation:

$$X^T (y - Xw) = \mathbf{0}$$

Distributing $X^T$ immediately delivers the **Normal Equation**:

$$X^T X w = X^T y$$

If $X$ has linearly independent columns (full column rank $d$), the Gram matrix $X^T X \in \mathbb{R}^{d \times d}$ is non-singular and invertible, yielding the classic analytical solution:

$$w^* = (X^T X)^{-1} X^T y$$

---

## 3. The Mathematics: Derivation, the Hat Matrix and Gauss-Markov

### Analytical Derivation from the Loss Function

We can also derive the Normal Equation via vector calculus by minimizing the **Residual Sum of Squares (RSS)**:

$$\mathcal{L}_{\text{RSS}}(w) = \|y - Xw\|_2^2 = (y - Xw)^T (y - Xw)$$

Expanding the quadratic form using matrix transpose properties $(A - B)^T = A^T - B^T$:

$$\mathcal{L}_{\text{RSS}}(w) = (y^T - w^T X^T)(y - Xw) = y^T y - y^T X w - w^T X^T y + w^T X^T X w$$

Because $y^T X w$ is a scalar ($1 \times 1$ matrix), it equals its own transpose: $(y^T X w)^T = w^T X^T y$. Grouping like terms:

$$\mathcal{L}_{\text{RSS}}(w) = y^T y - 2 w^T X^T y + w^T (X^T X) w$$

To find the stationary point, we compute the gradient with respect to the parameter vector $w \in \mathbb{R}^d$. We apply two fundamental matrix calculus identities:
1. $\nabla_w (w^T a) = a$
2. $\nabla_w (w^T A w) = (A + A^T) w$; since $X^T X$ is symmetric, $(X^T X + (X^T X)^T) = 2 X^T X$

Differentiating $\mathcal{L}_{\text{RSS}}(w)$:

$$\nabla_w \mathcal{L}_{\text{RSS}}(w) = \mathbf{0} - 2 X^T y + 2 (X^T X) w$$

Setting the gradient to zero:

$$-2 X^T y + 2 X^T X w = \mathbf{0} \implies X^T X w = X^T y$$

To verify that this critical point is a global minimum, we compute the Hessian matrix (the second partial derivative matrix):

$$\nabla_w^2 \mathcal{L}_{\text{RSS}}(w) = \frac{\partial}{\partial w^T} \left( -2 X^T y + 2 X^T X w \right) = 2 X^T X$$

For any non-zero vector $z \in \mathbb{R}^d$:

$$z^T (2 X^T X) z = 2 (X z)^T (X z) = 2 \|X z\|_2^2 \ge 0$$

If $X$ has full column rank ($\text{rank}(X) = d$), then $X z = \mathbf{0}$ if and only if $z = \mathbf{0}$. Therefore, $z^T (2 X^T X) z > 0$ for all $z \ne \mathbf{0}$. The Hessian is strictly **positive definite**, proving that $\mathcal{L}_{\text{RSS}}(w)$ is strictly convex and the Normal Equation solution $w^*$ is the unique global minimum.

### The Projection and Annihilator Matrices

Substituting the optimal weight vector $w^*$ back into the linear predictor gives:

$$\hat{y} = X w^* = X (X^T X)^{-1} X^T y$$

We define the **Hat Matrix** (or orthogonal projection operator onto $\text{Col}(X)$) as:

$$P = X (X^T X)^{-1} X^T \in \mathbb{R}^{n \times n}$$

Thus, $\hat{y} = P y$. The projection matrix $P$ possesses two critical algebraic properties:
1. **Symmetry:** $P^T = (X (X^T X)^{-1} X^T)^T = X ((X^T X)^{-1})^T X^T = X (X^T X)^{-1} X^T = P$
2. **Idempotence:** $P^2 = P \cdot P = X (X^T X)^{-1} (X^T X) (X^T X)^{-1} X^T = X (X^T X)^{-1} X^T = P$

Geometrically, idempotence means projecting a vector that is already on the subspace changes nothing ($P(Py) = Py$).

Similarly, the residual error can be written using the **Annihilator Matrix** (or residual maker) $M$:

$$e = y - \hat{y} = y - P y = (I_n - P) y = M y$$

where $M = I_n - X(X^T X)^{-1}X^T$. $M$ is also symmetric and idempotent ($M^T = M$, $M^2 = M$), and satisfies $M X = (I_n - P)X = X - PX = X - X = \mathbf{0}$, algebraically confirming that the residual vector is entirely orthogonal to the design matrix.

```
       Geometric Decomposition of Observation Space R^n
       =================================================
       
                 y (Target vector in R^n)
                /|
               / |
              /  |
             /   |  e = (I - P)y = My   [Residual: Orthogonal complement]
            /    |                      [Dimension: n - d]
           /     |
          /      v
         +------> \hat{y} = Py = Xw*    [Projection: Subspace Col(X)]
        0                               [Dimension: d]
```

### The Gauss-Markov Theorem and BLUE

Why is Ordinary Least Squares the default linear estimator across all statistical and physical sciences? The answer is formalized by the **Gauss-Markov Theorem**.

#### The 5 Core Gauss-Markov Assumptions
Under the classical linear regression model $y = X w + \varepsilon$:
1. **Linearity in Parameters:** The relationship between features and target is linear: $y = X w + \varepsilon$.
2. **Strict Exogeneity:** The expected error conditioned on all features is zero: $\mathbb{E}[\varepsilon \mid X] = \mathbf{0}$. This implies features are uncorrelated with the noise.
3. **Full Rank (No Perfect Multicollinearity):** $\text{rank}(X) = d < n$. The columns of $X$ are linearly independent; $(X^T X)$ is strictly invertible.
4. **Spherical Errors (Homoscedasticity & No Autocorrelation):** The conditional variance-covariance matrix of the error vector is constant and diagonal:
   $$\text{Cov}(\varepsilon \mid X) = \mathbb{E}[\varepsilon \varepsilon^T \mid X] = \sigma^2 I_n$$
   - *Homoscedasticity:* Every observation $i$ has identical noise variance $\text{Var}(\varepsilon_i \mid X) = \sigma^2$.
   - *No Autocorrelation:* Errors between distinct observations $i \ne j$ are uncorrelated: $\text{Cov}(\varepsilon_i, \varepsilon_j \mid X) = 0$.
5. **Deterministic/Exogenous Design Matrix:** $X$ is treated as fixed across repeated sampling (or conditioned upon).

#### Theorem Statement: BLUE
Under assumptions (1) through (4), the Ordinary Least Squares estimator $\hat{w}_{\text{OLS}} = (X^T X)^{-1} X^T y$ is the **B.L.U.E.** (**B**est **L**inear **U**nbiased **E**stimator).
- **Linear:** $\hat{w} = C y$ where $C = (X^T X)^{-1} X^T$ is a fixed matrix function of $X$.
- **Unbiased:** $\mathbb{E}[\hat{w} \mid X] = w$.
- **Best:** For any other linear unbiased estimator $\tilde{w} = A y$, the variance-covariance matrix $\text{Cov}(\tilde{w} \mid X) - \text{Cov}(\hat{w}_{\text{OLS}} \mid X)$ is a positive semi-definite matrix. In other words, $\hat{w}_{\text{OLS}}$ attains the minimum possible estimation variance among all linear unbiased estimators.

#### Step-by-Step Proof of BLUE
**Step 1: Verify Unbiasedness of OLS.**
$$\hat{w} = (X^T X)^{-1} X^T (X w + \varepsilon) = (X^T X)^{-1}(X^T X) w + (X^T X)^{-1} X^T \varepsilon = w + (X^T X)^{-1} X^T \varepsilon$$
Taking expectations:
$$\mathbb{E}[\hat{w} \mid X] = w + (X^T X)^{-1} X^T \mathbb{E}[\varepsilon \mid X] = w + \mathbf{0} = w$$

**Step 2: Compute Covariance of OLS.**
$$\text{Cov}(\hat{w} \mid X) = \mathbb{E}[(\hat{w} - w)(\hat{w} - w)^T \mid X] = \mathbb{E}[((X^T X)^{-1} X^T \varepsilon)((X^T X)^{-1} X^T \varepsilon)^T \mid X]$$
$$= (X^T X)^{-1} X^T \mathbb{E}[\varepsilon \varepsilon^T \mid X] X (X^T X)^{-1}$$
Since $\mathbb{E}[\varepsilon \varepsilon^T \mid X] = \sigma^2 I_n$:
$$\text{Cov}(\hat{w} \mid X) = \sigma^2 (X^T X)^{-1} X^T X (X^T X)^{-1} = \sigma^2 (X^T X)^{-1}$$

**Step 3: Define an Alternative Linear Unbiased Estimator.**
Let $\tilde{w} = C y$, where $C \in \mathbb{R}^{d \times n}$. Let $C = (X^T X)^{-1} X^T + D$, where $D$ represents the deviation from the OLS operator.
For $\tilde{w}$ to be unbiased:
$$\mathbb{E}[\tilde{w} \mid X] = \mathbb{E}[C (X w + \varepsilon) \mid X] = C X w + C \mathbb{E}[\varepsilon \mid X] = C X w$$
For $C X w = w$ to hold for all $w$, we must have $C X = I_d$. Expanding with $D$:
$$C X = ((X^T X)^{-1} X^T + D) X = (X^T X)^{-1} X^T X + D X = I_d + D X = I_d \implies D X = \mathbf{0}$$

**Step 4: Compute the Covariance of the Alternative Estimator.**
$$\tilde{w} - w = C(Xw + \varepsilon) - w = (CX - I)w + C\varepsilon = \mathbf{0} + C\varepsilon = C\varepsilon$$
$$\text{Cov}(\tilde{w} \mid X) = \mathbb{E}[C \varepsilon \varepsilon^T C^T \mid X] = C (\sigma^2 I_n) C^T = \sigma^2 C C^T$$
Substitute $C = (X^T X)^{-1} X^T + D$:
$$C C^T = \left( (X^T X)^{-1} X^T + D \right) \left( X (X^T X)^{-1} + D^T \right)$$
$$= (X^T X)^{-1} X^T X (X^T X)^{-1} + (X^T X)^{-1} X^T D^T + D X (X^T X)^{-1} + D D^T$$
Because $D X = \mathbf{0}$, its transpose $X^T D^T = (D X)^T = \mathbf{0}^T = \mathbf{0}$. The cross-terms vanish:
$$C C^T = (X^T X)^{-1} + D D^T$$
Multiplying by $\sigma^2$:
$$\text{Cov}(\tilde{w} \mid X) = \sigma^2 (X^T X)^{-1} + \sigma^2 D D^T = \text{Cov}(\hat{w}_{\text{OLS}} \mid X) + \sigma^2 D D^T$$
Because $D D^T$ is an outer product matrix, it is guaranteed to be positive semi-definite ($v^T (D D^T) v = \|D^T v\|_2^2 \ge 0$ for all $v$). Therefore:
$$\text{Var}(c^T \tilde{w}) \ge \text{Var}(c^T \hat{w}_{\text{OLS}}) \quad \forall c \in \mathbb{R}^d$$
The equality holds if and only if $D = \mathbf{0}$, meaning $\tilde{w} = \hat{w}_{\text{OLS}}$. $\blacksquare$

---

## 4. What the Line Hides: Residuals, Spread and Leverage

A fitted line is easy to get and easy to over-trust. Three checks catch most of the damage, and each is a picture or a number you can get in a few lines.

### The Residuals Should Look Like Nothing

If a straight line is the right shape, what is left over, the residuals, should look like random scatter around zero: no bend, no funnel, no streaks. The classic real example is the Engel data, the annual income and food spending of 235 working-class Belgian households in 1857 (Koenker and Bassett used it in their 1982 *Econometrica* paper, and it ships with `statsmodels`). The line is a good fit by $R^2$ (0.83), and the residual plot says what $R^2$ does not:

![Top: food spending against income for 235 households with the least-squares line, food = 147 + 0.485 times income, R squared 0.83. Bottom: the residuals against the fitted values fan out as spending grows: the standard deviation of the residuals is 48 for the poorest third of households, 75 for the middle third and 173 for the richest third.](images/engel-food-income.svg)

*The same fit, twice. Above, the line and the data. Below, what the line misses: the scatter widens about 3.6 times from the poorest third of households to the richest.*

The spread of the residuals grows with income (Workflow 1 gives the numbers and a formal test). That is **heteroscedasticity**, the failure of the fourth Gauss-Markov assumption of section 3. OLS still gives an unbiased line, but its standard errors and intervals are wrong, and the households with the most scatter pull on the fit as hard as the quiet ones. The usual remedies are a transformation of the data (the Independent Challenge fits the logarithms), weights, or standard errors that do not assume equal spread.

### Which Assumption Broke?

| Assumption (Gauss-Markov) | A failure you can see | How to notice | What to do |
| :--- | :--- | :--- | :--- |
| **Linear in the parameters** | A curve (Anscombe II) | The residuals bend against the fitted values or against a feature | Add terms or transform a feature (Module 02) |
| **Errors have mean zero given $X$** (no omitted driver) | A missing cause that moves with $x$ | Often invisible in the residuals: think about what else drives $y$ | Change the data or the design ([Track 14, causal inference](../../14-privacy-and-causal-inference/README.md), is planned) |
| **Full column rank** | Duplicate or nearly duplicate columns | A huge condition number, coefficients that swing between fits | Drop or combine columns, or regularise (Module 03) |
| **Constant spread, uncorrelated errors** | A funnel (Engel), or runs of same-sign residuals in time order | A funnel in the residual plot, a test such as Breusch-Pagan, autocorrelation | Transform, weight, robust standard errors, or a time-series model (Track 07) |

### Leverage: One Point Can Hold the Line

The projection matrix $P$ of section 3 has a use beyond the proof: its diagonal entries $h_i = P_{ii}$ are the **leverages**. Leverage measures how much the fitted value at point $i$ is pulled by that point's own $y$: $\hat{y}_i = \sum_j P_{ij} y_j$, and $h_i$ is the weight of $y_i$ in it. Three facts follow from $P$ being a symmetric, idempotent projection of rank $d$:

$$0 \le h_i \le 1, \qquad \sum_i h_i = \text{trace}(P) = d, \qquad \text{Var}(e_i) = \sigma^2 (1 - h_i)$$

The average leverage is therefore $d/n$, and a common rule of thumb flags points above $2d/n$. A point with $h_i = 1$ makes its own residual exactly zero: the line is forced through it. In Anscombe's fourth set that is the point at $x = 19$ (Workflow 2 shows $h = 1.00$ and a residual of $0.00$ there), and it is the whole reason the picture has a slope. High leverage is about where a point sits along $x$, not how far it is from the line, so a point can hold the line while looking perfectly well fitted.

### A Real Multi-Feature Fit: How Good Is It, Really?

With more than one feature a plot of the line is no longer possible, and the honest question becomes how well the model predicts data it has not seen. Workflow 3 fits the 442-patient diabetes dataset that ships with scikit-learn (ten baseline measurements, the target a measure of disease progression a year later). The training $R^2$ is 0.555 but on held-out patients it is 0.359, and the typical error is 56.4 against 70.5 for a model that always predicts the average. OLS is a real improvement over nothing and a modest one; most of the track that follows is about doing better than this, and about knowing which part of the number to trust.

---

## 5. Real Case Study: The Textbook Formula Loses Its Digits

The formula in section 1.5 says $w = (X^T X)^{-1} X^T y$. Computing exactly that, in floating point, is the textbook way, and the evidence is that it throws digits away. The measurement is clean because NIST published the correct answer for two kinds of problems, one made from a formula and one made from real data, and a score for "how many digits of every coefficient are right" is easy to define: the number of correct significant digits of the worst coefficient, at most about 16 for a `float64`.

The program below (standard library only, so it runs in the page) solves each problem two ways. **Normal equations**: form $X^T X$ and $X^T y$ and solve by Gaussian elimination with pivoting. **QR**: factor $X$ itself with Householder reflections and back-substitute, never forming $X^T X$.

```python
"""How many digits of the answer survive? Normal equations against QR.

Standard library only, so it runs in the page.
"""
import math


def gram(X, y):
    """The normal equations: A = X'X and b = X'y."""
    n, d = len(X), len(X[0])
    A = [[sum(X[k][i] * X[k][j] for k in range(n)) for j in range(d)] for i in range(d)]
    b = [sum(X[k][i] * y[k] for k in range(n)) for i in range(d)]
    return A, b


def back_substitute(R, z):
    """Solve R w = z when R is upper triangular: the last unknown first."""
    d = len(z)
    w = [0.0] * d
    for r in range(d - 1, -1, -1):
        w[r] = (z[r] - sum(R[r][k] * w[k] for k in range(r + 1, d))) / R[r][r]
    return w


def solve_normal(X, y):
    """Gaussian elimination with partial pivoting on X'X w = X'y."""
    A, b = gram(X, y)
    d = len(b)
    M = [row[:] + [b[i]] for i, row in enumerate(A)]
    for c in range(d):
        pivot = max(range(c, d), key=lambda r: abs(M[r][c]))
        M[c], M[pivot] = M[pivot], M[c]
        for r in range(c + 1, d):
            f = M[r][c] / M[c][c]
            for k in range(c, d + 1):
                M[r][k] -= f * M[c][k]
    return back_substitute([row[:d] for row in M], [row[d] for row in M])


def solve_qr(X, y):
    """Householder QR: rotate X to upper-triangular form, apply the same rotations to y, then back-substitute. X'X is never formed."""
    n, d = len(X), len(X[0])
    M = [row[:] + [y[i]] for i, row in enumerate(X)]
    for c in range(d):
        norm = math.sqrt(sum(M[i][c] ** 2 for i in range(c, n)))
        alpha = -norm if M[c][c] > 0 else norm
        v = [0.0] * n
        for i in range(c, n):
            v[i] = M[i][c]
        v[c] -= alpha
        v_sq = sum(v[i] ** 2 for i in range(c, n))
        for j in range(c, d + 1):
            f = 2.0 * sum(v[i] * M[i][j] for i in range(c, n)) / v_sq
            for i in range(c, n):
                M[i][j] -= f * v[i]
    top = M[:d]  # the upper-triangular R and the first d entries of Q'y
    return back_substitute([row[:d] for row in top], [row[d] for row in top])


def correct_digits(w, truth):
    """NIST's measure: the number of correct significant digits of the worst coefficient (at most 16 for a float64)."""
    worst = 16.0
    for got, want in zip(w, truth):
        error = abs(got - want) / abs(want)
        worst = min(worst, 16.0 if error == 0 else -math.log10(error))
    return max(0.0, worst)


# 1. A polynomial with a known answer: y = 1 + x + x^2 + ... + x^d at x = 0, 1, ..., 20, so every coefficient is exactly 1.
print("degree  normal equations   QR")
for degree in range(1, 12):
    xs = list(range(21))
    X = [[float(x) ** p for p in range(degree + 1)] for x in xs]
    y = [float(sum(x ** p for p in range(degree + 1))) for x in xs]
    truth = [1.0] * (degree + 1)
    ne = correct_digits(solve_normal(X, y), truth)
    qr = correct_digits(solve_qr(X, y), truth)
    print(f"{degree:6d} {ne:12.1f} digits {qr:6.1f} digits")

# 2. The Longley data (Longley 1967): 16 years of US employment, six predictors that move together.
# NIST published the answer to 15 digits, so each solver can be scored.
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
X = [[1.0] + r[1:] for r in table]
certified = [-3482258.63459582, 15.0618722713733, -0.0358191792925910,
             -2.02022980381683, -1.03322686717359, -0.0511041056535807, 1829.15146461355]
print()
for name, solver in [("normal equations", solve_normal), ("QR", solve_qr)]:
    w = solver(X, y)
    print(f"Longley, {name:<16} {correct_digits(w, certified):5.1f} correct digits, intercept {w[0]:.4f}")
print(f"NIST certified intercept          {certified[0]:.4f}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
degree  normal equations   QR
     1         16.0 digits   15.0 digits
     2         12.2 digits   13.6 digits
     3         10.5 digits   12.1 digits
     4          8.4 digits   10.5 digits
     5          6.6 digits    9.5 digits
     6          4.2 digits    8.3 digits
     7          1.8 digits    6.6 digits
     8          0.0 digits    5.8 digits
     9          0.0 digits    4.5 digits
    10          0.0 digits    2.2 digits
    11          0.0 digits    0.7 digits

Longley, normal equations   7.4 correct digits, intercept -3482258.6539
Longley, QR                13.0 correct digits, intercept -3482258.6346
NIST certified intercept          -3482258.6346
```

![Line chart of how many correct digits two least-squares solvers keep as the polynomial degree grows from 1 to 11. Both lose digits, the normal equations much faster: they keep none from degree 8, while QR still has about 6 digits there and 1 digit at degree 11.](images/digits-lost-normal-equations-vs-qr.svg)

*The same table as the first half of the output. The two solvers see the same data and the same answer; one of them runs out of digits three degrees earlier.*

What to notice:

- **Both lose digits as the columns become nearly collinear, the normal equations faster.** At degree 5 (this is NIST's Wampler 1 problem exactly) the normal equations keep 6.6 digits and QR 9.5. At degree 8 the normal equations return **no correct digit** while QR keeps 5.8.
- **The cause is the columns, not the data.** $x, x^2, x^3, \dots$ over the range 0 to 20 grow together, so each column is nearly a multiple of its neighbour. That is **multicollinearity**, and it is the same coupling that tilted the bowl of section 1.2: the valley is a long, thin ridge, and a position along it is hard to pin down.
- **The Longley data lose digits too, on real numbers.** The normal equations return 7.4 correct digits of the certified answer, QR 13.0: the intercept is $-3482258.6539$ against the certified $-3482258.6346$. Seven digits is plenty *for these data*: the intercept's standard error is about 890,000, so the statistics are good to one or two digits and the arithmetic is not the bottleneck. The lesson is the margin. These data happen to leave room, and a polynomial of degree 8 does not.

### Why: Condition Numbers

### The Root Cause: Condition Numbers and IEEE 754 Floating-Point Limits

The condition number of a matrix $A$, denoted $\kappa(A)$, measures how sensitive the solution of a linear system $A w = b$ is to perturbations in $b$ or round-off errors in $A$:

$$\kappa(A) = \|A\|_2 \|A^{-1}\|_2 = \frac{\sigma_{\max}(A)}{\sigma_{\min}(A)}$$

where $\sigma_{\max}$ and $\sigma_{\min}$ are the maximum and minimum singular values of $A$. In an OLS formulation, our design matrix $X$ has singular values $\sigma_i$. When we construct the Gram matrix $A = X^T X$, its singular values are the squared singular values of $X$:

$$\sigma_i(X^T X) = \sigma_i(X)^2 \implies \kappa(X^T X) = \left( \frac{\sigma_{\max}(X)}{\sigma_{\min}(X)} \right)^2 = (\kappa(X))^2$$

This squaring effect is devastating:
- If two features are nearly collinear, $\sigma_{\min}(X)$ becomes very small. Suppose $\kappa(X) = 10^8$.
- Then $\kappa(X^T X) = (10^8)^2 = 10^{16}$.
- Standard 64-bit floating-point numbers (`float64`) have a 53-bit mantissa, providing roughly $\log_{10}(2^{53}) \approx 15.95$ decimal digits of precision.
- When $\kappa(A) \approx 10^{16}$, **up to all of the significant digits can be lost to floating-point rounding errors**. This is a worst-case bound: the measurements in the next sections show how much is really lost.

### Why Inversion Fails vs. QR Decomposition

When you calculate `np.linalg.inv(X.T @ X)`:
1. $X^T X$ is explicitly computed: floating-point cross-multiplications truncate trailing bits.
2. Inverting $X^T X$ via LU decomposition or Gauss-Jordan elimination divides by near-zero pivots, amplifying those truncated bits by $10^{16}$.

Instead, consider the **thin QR decomposition** of the design matrix $X \in \mathbb{R}^{n \times d}$:

$$X = Q R$$

where:
- $Q \in \mathbb{R}^{n \times d}$ has orthonormal columns: $Q^T Q = I_d$.
- $R \in \mathbb{R}^{d \times d}$ is an upper triangular matrix with positive diagonal entries.

Substitute $X = QR$ into the Normal Equation:

$$X^T X w = X^T y$$
$$(Q R)^T (Q R) w = (Q R)^T y$$
$$R^T (Q^T Q) R w = R^T Q^T y$$

Since $Q^T Q = I_d$:

$$R^T R w = R^T Q^T y$$

Multiplying both sides by $(R^T)^{-1}$ (since $R$ is triangular with non-zero diagonals):

$$R w = Q^T y$$

This is a triangular linear system! It requires no matrix inversion and can be solved directly via **back-substitution** in $O(d^2)$ operations. 

Crucially, observe the singular values of $R$:
Since $X^T X = R^T Q^T Q R = R^T R$, the singular values of $R$ are identical to the singular values of $X$:

$$\kappa(R) = \kappa(X)$$

By solving via QR decomposition, **the condition number is never squared**. A problem with $\kappa(X) = 10^8$ can keep about 8 digits of precision in `float64`, whereas the normal equations, working with $\kappa(X)^2 = 10^{16}$, can lose all 16.

The measured losses are smaller than that worst case. On the Longley data $\kappa(X^T X) = 2.4 \times 10^{19}$, far beyond the $4.5 \times 10^{15}$ a `float64` can resolve, and 7.4 digits survive anyway; on degree 5 the bound allows about 2.4 digits and 6.6 survive. The condition number is the right thing to watch, because it is what makes the loss possible, but it is a ceiling on the damage and not a forecast of it, and nothing in the output of a fit tells you which side of the ceiling you landed on.

### Which Solver, When

```mermaid
flowchart TD
    A["Fit a linear model"] --> B{"Columns on very different scales<br/>or nearly collinear?"}
    B -->|"no, and kappa is small"| C["Solve X^T X w = X^T y<br/>the fastest: 27 ms in Workflow 5"]
    B -->|"yes, or you are not sure"| D["Scale the columns first<br/>then lstsq or QR"]
    D --> E{"Is kappa still huge?"}
    E -->|"yes"| F["Drop or combine columns<br/>or regularise: Module 03"]
    E -->|"no"| G["Done: report kappa with the fit"]
```

Two honest points about the speed side. First, forming $X^T X$ costs $O(nd^2)$ and factoring it $O(d^3)$, while Householder QR costs about $2nd^2 - \tfrac{2}{3}d^3$: on well-conditioned data the normal equations are the fastest route and just as accurate, and Workflow 5 measures a factor of about 20 between solving them and building a QR (it is machine-dependent; the ordering is not). Second, the inverse is never the best choice: it is slower than a solve and no more accurate, and it produces an answer-shaped result when the matrix is singular (Exercise 4). The everyday fix costs nothing: **scale the columns** before fitting. On the Longley data, centring and scaling takes $\kappa$ from $4.9 \times 10^9$ to 110 and brings the normal equations from 7.4 digits to 10.9 (Workflow 4).

---

## 6. Practical Hands-On Verification Workflows (Python 3.13, NumPy 2.5.5, pandas 3.1.2, scikit-learn 1.10, statsmodels 0.15)

### Workflow 1: A Real Fit and Its Spread (Engel, 235 households)

```python
import numpy as np
import statsmodels.api as sm
from sklearn.linear_model import LinearRegression
from statsmodels.stats.diagnostic import het_breuschpagan

data = sm.datasets.engel.load_pandas().data          # 235 Belgian working-class households, 1857
X = sm.add_constant(data[["income"]])                # adds the column of ones for the intercept
fit = sm.OLS(data["foodexp"], X).fit()

print(f"households: {int(fit.nobs)}")
print(f"foodexp = {fit.params['const']:.2f} + {fit.params['income']:.4f} * income")
print(f"standard errors: intercept {fit.bse['const']:.2f}, slope {fit.bse['income']:.4f}")
print(f"R2 = {fit.rsquared:.3f}")

# the same line three more ways
skl = LinearRegression().fit(data[["income"]], data["foodexp"])
lst = np.linalg.lstsq(X.to_numpy(), data["foodexp"].to_numpy(), rcond=None)[0]
print(f"sklearn:  {skl.intercept_:.2f} + {skl.coef_[0]:.4f} * income")
print(f"lstsq:    {lst[0]:.2f} + {lst[1]:.4f} * income")

# do the residuals have the same spread everywhere?
resid = fit.resid
thirds = np.array_split(np.argsort(data["income"].to_numpy()), 3)
for name, idx in zip(["poorest third", "middle third", "richest third"], thirds):
    print(f"{name:14s} residual spread (std) = {resid.iloc[idx].std():6.1f}")
lm, p, _, _ = het_breuschpagan(resid, X)
print(f"Breusch-Pagan test for equal spread: p = {p:.1e}")
```

**Observed Output:**

```text
households: 235
foodexp = 147.48 + 0.4852 * income
standard errors: intercept 15.96, slope 0.0144
R2 = 0.830
sklearn:  147.48 + 0.4852 * income
lstsq:    147.48 + 0.4852 * income
poorest third  residual spread (std) =   48.3
middle third   residual spread (std) =   74.8
richest third  residual spread (std) =  172.6
Breusch-Pagan test for equal spread: p = 1.4e-25
```

What to notice:

- **Four routes, one line.** `statsmodels`, scikit-learn and `lstsq` all return 147.48 + 0.4852 × income. A household earning 1,000 francs is predicted to spend about 633 on food. The standard error of the slope is 0.0144, so an extra franc of income goes with between about 0.46 and 0.51 francs of food (an interval of two standard errors).
- **$R^2 = 0.83$ and a funnel.** The residual spread is 48 for the poorest third, 75 for the middle and 173 for the richest. The Breusch-Pagan test puts a number on it: $p = 1.4 \times 10^{-25}$, as clear a rejection of equal spread as you will see.

### Workflow 2: Leverage and the Hat Matrix

```python
import numpy as np

x_common = np.array([10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5], dtype=float)
sets = {
    "I": (x_common, np.array([8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68])),
    "IV": (np.array([8, 8, 8, 8, 8, 8, 8, 19, 8, 8, 8], dtype=float), np.array([6.58, 5.76, 7.71, 8.84, 8.47, 7.04, 5.25, 12.50, 5.56, 7.91, 6.89])),
}
for name, (x, y) in sets.items():
    X = np.column_stack([np.ones(len(x)), x])
    H = X @ np.linalg.solve(X.T @ X, X.T)            # the hat matrix P = X (X'X)^-1 X'
    h = np.diag(H)
    print(f"set {name:2s}: trace(H) = {h.sum():.2f}  (the number of parameters), largest leverage = {h.max():.2f} at x = {x[h.argmax()]:.0f}")
    print(f"        H @ H equals H: {np.allclose(H @ H, H)}   H symmetric: {np.allclose(H, H.T)}   its residual: {round((y - H @ y)[h.argmax()], 6) + 0.0:.2f}")
```

**Observed Output:**

```text
set I : trace(H) = 2.00  (the number of parameters), largest leverage = 0.32 at x = 4
        H @ H equals H: True   H symmetric: True   its residual: -0.74
set IV: trace(H) = 2.00  (the number of parameters), largest leverage = 1.00 at x = 19
        H @ H equals H: True   H symmetric: True   its residual: 0.00
```

What to notice:

- **The properties of section 3, checked.** The trace of $H$ is 2.00, the number of parameters; $H^2 = H$ and $H^T = H$ hold numerically.
- **Set I has no point to worry about:** the largest leverage is 0.32 (at $x = 4$), below the $2d/n = 4/11 = 0.36$ rule of thumb.
- **Set IV is held by one point.** Its leverage is 1.00 and its residual 0.00: the line goes exactly through $(19, 12.5)$. Remove that point and every remaining $x$ equals 8, so $S_{xx} = 0$ and there is no slope.

### Workflow 3: A Multi-Feature Fit, Judged on Held-Out Data

```python
import numpy as np
import statsmodels.api as sm
from sklearn.datasets import load_diabetes
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_squared_error, r2_score
from sklearn.model_selection import train_test_split

data = load_diabetes(as_frame=True)                  # 442 patients, 10 baseline measurements, disease progression a year later
X, y = data.data, data.target
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=0)

model = LinearRegression().fit(X_train, y_train)
print(f"train R2 = {r2_score(y_train, model.predict(X_train)):.3f}")
print(f"test  R2 = {r2_score(y_test, model.predict(X_test)):.3f}   RMSE = {np.sqrt(mean_squared_error(y_test, model.predict(X_test))):.1f}")
print(f"baseline that always predicts the training mean: test RMSE = {np.sqrt(mean_squared_error(y_test, np.full(len(y_test), y_train.mean()))):.1f}")

fit = sm.OLS(y_train, sm.add_constant(X_train)).fit()
table = fit.summary2().tables[1][["Coef.", "Std.Err.", "P>|t|"]]
print()
print(table.round(3).sort_values("P>|t|").head(5).to_string())
print(f"\ncondition number of the 10 standardised features: {np.linalg.cond(X_train.to_numpy()):.1f}")
```

**Observed Output:**

```text
train R2 = 0.555
test  R2 = 0.359   RMSE = 56.4
baseline that always predicts the training mean: test RMSE = 70.5

         Coef.  Std.Err.  P>|t|
const  153.068     2.956  0.000
bmi    593.407    75.909  0.000
bp     302.891    78.007  0.000
s5     703.184   189.056  0.000
sex   -208.666    69.553  0.003

condition number of the 10 standardised features: 21.4
```

What to notice:

- **The training score flatters.** $R^2$ is 0.555 on the 331 patients the model was fitted to and 0.359 on the 111 it was not (a random split with `random_state=0`; another split gives another number, which is a point of Module 01.03).
- **It still beats the baseline.** A model that always predicts the training mean has a test RMSE of 70.5; the fit has 56.4.
- **The coefficients are readable.** Body mass index (`bmi`), average blood pressure (`bp`) and a blood-serum measure (`s5`) have the clearest effects (small $p$-values), and `sex` also shows one. The features in this dataset were centred and scaled by scikit-learn's authors (each column's sum of squares is 1), which is why the coefficients are in the hundreds and why $\kappa = 21$ is tiny: a design matrix the solver can take for granted.

### Workflow 4: The Longley Problem in NumPy: Condition Numbers and Four Solvers

```python
import numpy as np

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
table = np.array([[float(v) for v in line.split()] for line in rows.splitlines()])
y, X = table[:, 0], np.column_stack([np.ones(len(table)), table[:, 1:]])
certified = np.array([-3482258.63459582, 15.0618722713733, -0.0358191792925910,
                      -2.02022980381683, -1.03322686717359, -0.0511041056535807, 1829.15146461355])


def digits(w):
    return max(0.0, min(16.0, np.min(-np.log10(np.abs(w - certified) / np.abs(certified) + 1e-300))))


print(f"condition number of X:    {np.linalg.cond(X):.2e}")
print(f"condition number of X'X:  {np.linalg.cond(X.T @ X):.2e}   (1 / machine epsilon = {1 / np.finfo(float).eps:.1e})")
Q, R = np.linalg.qr(X)
solvers = {
    "inv(X'X) @ X'y": np.linalg.inv(X.T @ X) @ X.T @ y,
    "solve(X'X, X'y)": np.linalg.solve(X.T @ X, X.T @ y),
    "QR: solve(R, Q'y)": np.linalg.solve(R, Q.T @ y),
    "lstsq (SVD)": np.linalg.lstsq(X, y, rcond=None)[0],
}
for name, w in solvers.items():
    print(f"{name:18s} {digits(w):5.1f} correct digits")

# the everyday fix: centre and scale the columns first
mu, sd = X[:, 1:].mean(axis=0), X[:, 1:].std(axis=0)
Z = np.column_stack([np.ones(len(y)), (X[:, 1:] - mu) / sd])
beta = np.linalg.solve(Z.T @ Z, Z.T @ y)
w = np.concatenate([[beta[0] - np.sum(beta[1:] / sd * mu)], beta[1:] / sd])
print(f"after scaling: kappa(Z) = {np.linalg.cond(Z):.1f}; normal equations give {digits(w):.1f} correct digits")
```

**Observed Output:**

```text
condition number of X:    4.86e+09
condition number of X'X:  2.38e+19   (1 / machine epsilon = 4.5e+15)
inv(X'X) @ X'y       7.4 correct digits
solve(X'X, X'y)      7.4 correct digits
QR: solve(R, Q'y)   10.9 correct digits
lstsq (SVD)         11.0 correct digits
after scaling: kappa(Z) = 110.5; normal equations give 10.9 correct digits
```

What to notice:

- **$\kappa(X^T X) = \kappa(X)^2$, up to rounding.** $(4.86 \times 10^9)^2 = 2.36 \times 10^{19}$ and NumPy reports $2.38 \times 10^{19}$ for $X^T X$; the reciprocal of machine epsilon, $4.5 \times 10^{15}$, is what a `float64` can resolve.
- **Inverting and solving are equally bad; QR and SVD are better.** `inv` and `solve` on $X^T X$ both keep 7.4 digits, `qr` 10.9 and `lstsq` 11.0. (The pure-Python Householder program of section 5 reached 13.0: the ranking between the careful methods depends on the implementation, the gap between them and the normal equations does not.)
- **Scaling is the cheap fix.** After centring and scaling the six predictors $\kappa$ is 110.5, and solving the normal equations gives 10.9 correct digits, as good as QR on the raw data.

### Workflow 5: What the Speed Difference Is

```python
import time
import numpy as np

rng = np.random.default_rng(0)
n, d = 200_000, 50
X = np.column_stack([np.ones(n), rng.normal(size=(n, d - 1))])
w_true = rng.normal(size=d)
y = X @ w_true + rng.normal(size=n)


def best_ms(fn, repeats=5):
    times = []
    for _ in range(repeats):
        t = time.perf_counter(); fn(); times.append(time.perf_counter() - t)
    return 1000 * min(times)


def via_inverse(): return np.linalg.inv(X.T @ X) @ X.T @ y
def via_solve(): return np.linalg.solve(X.T @ X, X.T @ y)
def via_qr():
    Q, R = np.linalg.qr(X)
    return np.linalg.solve(R, Q.T @ y)
def via_lstsq(): return np.linalg.lstsq(X, y, rcond=None)[0]


print(f"n = {n:,} rows, d = {d} columns, best of 5")
for name, fn in [("inv(X'X) @ X'y", via_inverse), ("solve(X'X, X'y)", via_solve), ("QR", via_qr), ("lstsq (SVD)", via_lstsq)]:
    w = fn()
    print(f"{name:16s} {best_ms(fn):8.1f} ms   largest error in w = {np.abs(w - w_true).max():.4f}")
```

**Observed Output (one laptop, Windows, best of 5; the times are machine-dependent, the order is not):**

```text
n = 200,000 rows, d = 50 columns, best of 5
inv(X'X) @ X'y       48.5 ms   largest error in w = 0.0076
solve(X'X, X'y)      27.0 ms   largest error in w = 0.0076
QR                  591.9 ms   largest error in w = 0.0076
lstsq (SVD)         269.9 ms   largest error in w = 0.0076
```

What to notice:

- **On well-conditioned data all four are equally accurate** (largest error 0.0076, the noise in the data) and the choice is speed: solving the normal equations is the fastest, the explicit inverse is slower and no better, `lstsq` (SVD) about ten times slower and QR about twenty.
- **That is the trade.** The careful methods cost a constant factor and buy safety on the problems of section 5. For a one-off fit, take the safety; for a retraining job over millions of rows that you have checked is well conditioned, the normal equations are a reasonable choice, with $\kappa$ logged next to the result.

---

## 7. Hands-On Exercises and Independent Challenge

### Practical Exercises

1. **By hand.** Fit a line to $(1, 3), (2, 5), (3, 7), (4, 10)$. Give the slope, the intercept, the four residuals, the RSS, and the prediction at $x = 5$.
2. **Why zero?** A least-squares line with an intercept always has residuals that sum to zero. Explain why using the normal equation, and say what the sum is for the Engel fit in Workflow 1 (computed in floating point).
3. **Units.** Re-fit the Engel data with income measured in *thousands* of francs. What happens to the slope, the intercept and $R^2$? What does that say about comparing coefficient sizes?
4. **A duplicate column.** A house-price dataset has area in square feet and, by mistake, the same area in square metres ($\text{sqm} = 0.092903 \times \text{sqft}$) next to the number of bedrooms. What does the rank of $X$ tell you, what does `np.linalg.inv(X.T @ X) @ X.T @ y` return, and what does `np.linalg.lstsq` return? Use this data (200 houses):

   ```python
   import numpy as np

   rng = np.random.default_rng(7)
   n = 200
   sqft = rng.uniform(600, 3500, n)
   beds = rng.integers(1, 6, n).astype(float)
   price = 50_000 + 150 * sqft + 12_000 * beds + rng.normal(0, 20_000, n)
   X = np.column_stack([np.ones(n), sqft, sqft * 0.092903, beds])
   ```

5. **Leverage.** In Anscombe's set IV, what is the least-squares slope after you delete the point at $x = 19$?

<details><summary>Answers</summary>

1. $\bar{x} = 2.5$, $\bar{y} = 6.25$, $S_{xx} = 5$, $S_{xy} = 11.5$, so the **slope is 2.3** and the **intercept 0.5**. The predictions are 2.8, 5.1, 7.4, 9.7, so the residuals are $0.2, -0.1, -0.4, 0.3$ (they sum to 0) and $\text{RSS} = 0.04 + 0.01 + 0.16 + 0.09 = $ **0.30**. At $x = 5$ the prediction is $0.5 + 2.3 \times 5 = $ **12.0**.
2. The first row of $X^T e = 0$ is $\mathbf{1}^T e = \sum_i e_i = 0$, because the column of ones is one of the columns of $X$ and the residuals are orthogonal to every column. For the Engel fit the sum is $-1.0 \times 10^{-10}$ and $\sum x_i e_i = -1.2 \times 10^{-7}$: zero up to the rounding of a `float64`, against residuals of size 100 and incomes of size 1,000. A model fitted without an intercept does not get this property (Common Mistakes, section 8).
3. The **slope is multiplied by 1,000** (0.4852 becomes 485.18), the **intercept stays 147.475** and **$R^2$ stays 0.8304**. Rescaling a column rescales its coefficient the other way and changes nothing about the fit, so the *size* of a coefficient is not its importance: compare coefficients only after putting the features on a common scale.
4. The rank is **3 of 4 columns** (the sqm column is a multiple of the sqft column) and $\kappa(X) = 4.0 \times 10^{16}$. There is no unique answer: any split of the area effect between the two columns fits equally well. `inv` raises no error and returns a confident vector, weights of 19.4 for sqft and 1,460.2 for sqm. `lstsq` returns the minimum-norm split, 145.79 and 13.54. The only identified quantity is the combination per square foot: $19.4 + 1460.2 \times 0.092903 = 155.1$ from `inv` against $145.79 + 13.54 \times 0.092903 = 147.05$ from `lstsq`, with 150 as the value used to make the data. The inverse of a singular matrix gave an answer-shaped result, and that is the real danger.
5. With the point at $x = 19$ removed, all ten remaining points have $x = 8$, so $S_{xx} = 0$ and the slope is **undefined**: the single point was the whole evidence for a slope, which is what a leverage of 1.00 means.

</details>

### Independent Challenge

Refit the Engel data on a log-log scale, $\ln(\text{food}) = a + b \ln(\text{income})$, and answer: (1) what are $a$, $b$ and $R^2$, and how do you read $b$ (an *elasticity*)? (2) Does the funnel in the residuals go away? Report the spread by income third and the Breusch-Pagan $p$-value. (3) What does each model predict for a household with an income of 1,000 francs, and which would you use for a household with an income of 5,000?

<details><summary>Answer</summary>

1. $a = 0.5451$, $b = 0.8559$, $R^2 = 0.884$. The coefficient $b$ is an elasticity: a 1% higher income goes with about 0.86% higher food spending. A value below 1 means food takes a smaller *share* of the budget as income rises, which is Engel's law, the observation the dataset is named after.
2. **Mostly.** The residual standard deviation by third is 0.119, 0.131 and 0.158 (a ratio of 1.3, against 3.6 before), so the funnel is nearly gone. The Breusch-Pagan test still rejects equal spread ($p = 1.8 \times 10^{-4}$, against $1.4 \times 10^{-25}$): with 235 observations the test is sensitive enough to see a remainder. A transformation shrinks heteroscedasticity, and standard errors that tolerate unequal spread (`fit(cov_type="HC3")` in `statsmodels`) are the next step if the intervals matter.
3. At 1,000 francs the log-log model predicts **637.4** and the straight-line model **632.7**: they agree where the data are dense. At 5,000 francs, past the richest household in the data (4,958), the straight line extrapolates a food bill that grows by the same amount per franc for ever, the log-log model one that grows more slowly; neither is trustworthy far outside the data, and the right answer is "we have one household up there".

</details>

---

## 8. Common Mistakes and Troubleshooting

### Anti-Pattern 1: Direct Inversion of the Gram Matrix

```python
# -------------------------------------------------------------
# DANGEROUS: Naive mathematical formula from textbook
# -------------------------------------------------------------
def fit_linear_regression_naive(X: np.ndarray, y: np.ndarray) -> np.ndarray:
    # Can lose most of its digits once the condition number is large (section 5 measures how many)
    # Allocates intermediate (d x d) inverse matrix in memory
    w = np.linalg.inv(X.T @ X) @ X.T @ y
    return w

# -------------------------------------------------------------
# ROBUST: Direct LAPACK solve with conditioning guard
# -------------------------------------------------------------
def fit_linear_regression_production(
    X: np.ndarray, y: np.ndarray, cond_thresh: float = 1e12
) -> np.ndarray:
    XTX = X.T @ X
    kappa = np.linalg.cond(XTX)
    
    if kappa > cond_thresh:
        # Fall back to truncated SVD or warn operator of multicollinearity
        import warnings
        warnings.warn(
            f"Ill-conditioned design matrix: kappa(X^T X) = {kappa:.2e} > {cond_thresh:.2e}. "
            "Falling back to SVD pseudoinverse.",
            RuntimeWarning,
        )
        return np.linalg.pinv(X) @ y
    
    # LAPACK dposv (Cholesky) or dgesv (LU) solver: fast and stable
    return np.linalg.solve(XTX, X.T @ y)
```

### Anti-Pattern 2: Forgetting the Bias/Intercept Column

A common bug in custom backend pipelines is passing raw features $X \in \mathbb{R}^{n \times d}$ directly into the solver without prepending a column of ones:

$$\hat{y}_i = \sum_{j=1}^d w_j X_{ij}$$

This forces the fitted regression hyperplane to pass through the origin $(0, 0, \dots, 0)$. If the target variable has a non-zero mean ($\mathbb{E}[y] \ne 0$), the residuals will be severely biased, the mean of the residuals will not equal zero ($\sum e_i \ne 0$), and $R^2$ can become negative!

| Aspect | Without Intercept Column | With Intercept Column (`np.c_[np.ones(n), X]`) |
| :--- | :--- | :--- |
| **Hyperplane Constraint** | Forced to pass through $(0, 0, \dots, 0)$ | Free translation offset $w_0$ along target axis |
| **Residual Sum $\sum e_i$** | Non-zero: $\sum (y_i - \hat{y}_i) \ne 0$ | Guaranteed zero: $\sum (y_i - \hat{y}_i) = 0$ |
| **Gauss-Markov Validity** | Violated if $\mathbb{E}[y \mid X = \mathbf{0}] \ne 0$ | Strictly satisfies $\mathbb{E}[\varepsilon] = 0$ |
| **$R^2$ Metric Guarantee** | Can be negative ($-\infty < R^2 \le 1$) | Strictly bounded between $0 \le R^2 \le 1$ |

### Anti-Pattern 3: In-Memory Gram Matrix Allocation on Huge $d$

If your feature set contains $d = 100,000$ sparse text features or genomic markers:
- The Gram matrix $X^T X$ has size $100,000 \times 100,000$.
- In `float64`, storing this single dense matrix requires:
  $$100,000 \times 100,000 \times 8 \text{ bytes} = 80 \times 10^9 \text{ bytes} \approx 80 \text{ GB RAM}$$
- Attempting `X.T @ X` will instantly trigger an out-of-memory (OOM) kill from the OS kernel.
- **Rule of Thumb:**
  - If $d \le 10,000$ and $n \le 1,000,000$: Normal equation via QR or `solve()` is optimal.
  - If $d > 10,000$: the $d \times d$ matrix $X^\top X$ alone is about 800 MB in float64 and its factorisation costs $O(d^3)$, so iterative first-order optimization (Gradient Descent, Module 01) is usually the practical choice. The threshold is a rule of thumb that depends on memory and time, not a limit of the method.

### Anti-Pattern 4: Trusting $R^2$ Without a Plot

All four of Anscombe's datasets have $R^2 = 0.67$. A high or a low $R^2$ says how much of the variation the line explains, not whether a line is the right shape, whether the spread is constant, or whether one point is doing all the work. **Always plot the data and the residuals**; it takes seconds.

### Anti-Pattern 5: Judging a Fit on the Data It Was Fitted To

The training $R^2$ of the diabetes model is 0.555 and its test $R^2$ is 0.359. Every fitted model looks better on its own training data. Hold data out (Module 01) and quote the held-out number.

### Anti-Pattern 6: Reading a Coefficient as a Lever

A coefficient says how $y$ differs between rows that differ in $x$ with the other columns held fixed in the data. It does not say what would happen if you *changed* $x$: the households that spend more on food are richer, and giving a household money is a different thing. Causal claims need a design, not a fit (Track 14).

---

## 9. Check your understanding

<details><summary><strong>Checkpoint 1: You fitted a line, $R^2 = 0.83$, and a colleague says "good model". What do you do before you agree?</strong></summary>

Plot the data and the residuals against the fitted values, and check the spread (Engel's residuals widen 3.6 times from the poorest to the richest third, at the same $R^2$). Check for a point with high leverage (Anscombe IV has $R^2 = 0.67$ and one point carrying the slope). And evaluate on data the model has not seen: the diabetes fit goes from $R^2 = 0.555$ in training to 0.359 on held-out patients.

</details>

<details><summary><strong>Checkpoint 2: You retrain the same model a month later. Every prediction is nearly the same, but half the coefficients have changed sign. Why?</strong></summary>

Two or more columns are nearly collinear. The data pin down the *combination* of those columns well (so predictions agree) and not how it is split between them (so the weights swing); Exercise 4 is the extreme case. Check $\kappa(X)$, look at the correlation between the columns, then drop or combine columns, or regularise (Module 03). Do not interpret the individual coefficients of collinear columns.

</details>

<details><summary><strong>Checkpoint 3: A teammate wants to fit OLS to 100,000 sparse features "with the normal equation, it is closed-form". What do you tell them?</strong></summary>

$X^T X$ would be a dense $100{,}000 \times 100{,}000$ matrix: $8 \times 10^{10}$ bytes, about 80 GB, so it will not fit in memory, and factoring it costs $O(d^3) = 10^{15}$ operations. Use an iterative solver (Module 01, gradient descent), a sparse least-squares solver, or regularisation that also shrinks the problem (Module 03).

</details>

### Checkpoint Quiz

1. What does ordinary least squares minimise, and what are the slope and intercept formulas for one feature?
2. Why do the residuals of a fit with an intercept always sum to zero?
3. What is the hat matrix, and what does a leverage of 1 mean?
4. Why is `np.linalg.inv(X.T @ X) @ X.T @ y` a poor way to fit, what should you use instead, and when are the normal equations still fine?
5. Anscombe's four datasets share their line and $R^2$. What is the lesson?

<details><summary>Answers</summary>

1. The residual sum of squares $\sum_i (y_i - \hat{y}_i)^2$. For one feature $m = S_{xy}/S_{xx}$ and $b = \bar{y} - m\bar{x}$, so the line passes through $(\bar{x}, \bar{y})$.
2. The residual vector is orthogonal to every column of $X$ (the normal equation $X^T e = 0$), and one of the columns is all ones, so $\mathbf{1}^T e = \sum e_i = 0$.
3. $P = X(X^T X)^{-1}X^T$ maps $y$ to the fitted values $\hat{y} = Py$: the orthogonal projection onto the column space of $X$. Its diagonal entries are the leverages, between 0 and 1 and summing to $d$. A leverage of 1 means the fitted value equals that observation's own $y$: the line is forced through the point, and the point alone determines part of the fit.
4. It squares the condition number, the inverse is slower than a solve and just as inaccurate, and it returns a confident answer even when $X$ is rank deficient (Exercise 4). Use `np.linalg.lstsq` (SVD) or a QR factorisation, and scale the columns. The normal equations solved with `np.linalg.solve` are fine, and the fastest, when the columns are scaled and $\kappa$ is small and logged.
5. A line's summary numbers (slope, intercept, $R^2$) cannot tell a good fit from a misleading one: the data can be a curve, an outlier or a single high-leverage point. Plot the data and the residuals.

</details>

---

## 10. Interview practice

> [!interview]
> Explain to a product manager what a linear regression does, and what $R^2 = 0.83$ does and does not tell them.

<details><summary>What a strong answer covers</summary>

- It finds the straight line that makes the squared gaps between the line and the data as small as it can be; with one feature the line goes through the average point and its slope is how $y$ and $x$ move together relative to how much $x$ moves on its own.
- $R^2$ is the share of the variation in $y$ that the line accounts for (83%). It does **not** say a line is the right shape, that the model predicts new data as well, or that $x$ causes $y$.
- Name the checks you would make: the residual plot, a held-out score, any point with outsized influence. Anscombe's quartet is the one-line illustration.

</details>

> [!interview]
> You add a feature to a regression and several other coefficients change sign. What happened and what do you check?

<details><summary>What a strong answer covers</summary>

- The new feature is correlated with columns already in the model (multicollinearity): the data fix the combination of correlated columns well and the split between them badly, so individual coefficients become unstable while predictions stay about the same.
- Check: the correlation matrix, the condition number of the design matrix, variance inflation factors, and whether the coefficients' standard errors grew.
- Fix: drop or combine columns, regularise (ridge, Module 03), or accept that only the combination is interpretable. Never read one coefficient of a collinear group as "the effect of that feature".

</details>

> [!interview]
> Why should you not compute `inv(X.T @ X) @ X.T @ y`, and what do you do instead?

<details><summary>What a strong answer covers</summary>

- Forming $X^T X$ squares the condition number, and an explicit inverse adds more error and more work than solving the system; on Longley the textbook route keeps 7.4 correct digits where QR keeps 13.0, and at polynomial degree 8 it keeps none.
- It also hides rank deficiency: with duplicate columns `inv` returns a plausible-looking vector rather than failing.
- Instead: `np.linalg.lstsq` (SVD) or QR, after scaling the columns; the normal equations with a Cholesky solve when the problem is small, scaled and well conditioned, logging $\kappa$.
- Mention the cost: about a factor of ten to twenty on a large well-conditioned fit, which is the price of safety.

</details>

### Senior Drills: Proofs and Sizing

### Drill 1: The Idempotent Projection Matrix
**Question:** Prove algebraically that the Annihilator Matrix $M = I_n - X(X^T X)^{-1}X^T$ is idempotent ($M^2 = M$) and symmetric ($M^T = M$). Then prove that the vector of residuals $e = M y$ is completely uncorrelated with the model predictions $\hat{y} = P y$.

<details>
<summary>View Detailed Solution</summary>

**Part A: Symmetry & Idempotence**
1. Symmetry:
   $$M^T = (I_n - P)^T = I_n^T - P^T = I_n - P = M$$
   Since $P$ is symmetric, $M$ is symmetric.
2. Idempotence:
   $$M^2 = (I - P)(I - P) = I \cdot I - I \cdot P - P \cdot I + P^2 = I - 2P + P^2$$
   Since $P$ is idempotent ($P^2 = P$):
   $$M^2 = I - 2P + P = I - P = M$$

**Part B: Uncorrelated Residuals and Predictions**
The inner product between predictions $\hat{y}$ and residuals $e$ is:
$$\hat{y}^T e = (P y)^T (M y) = y^T P^T M y = y^T P M y$$
Evaluate the matrix product $P M$:
$$P M = P (I - P) = P - P^2 = P - P = \mathbf{0}$$
Therefore:
$$\hat{y}^T e = y^T (\mathbf{0}) y = 0$$
The fitted predictions and residuals are strictly orthogonal in $\mathbb{R}^n$, meaning their empirical sample covariance is identically zero.
</details>

---

### Drill 2: Complexity Calculation for Production Sizing
**Question:** You are designing an automated retraining cron job for a tabular model with $n = 2,000,000$ rows and $d = 200$ features. 
1. How many floating-point operations (FLOPs) are required to form $X^T X$?
2. How many FLOPs are required to solve the linear system via Cholesky decomposition ($\frac{1}{3} d^3$ FLOPs)?
3. Where is the computational bottleneck in the closed-form OLS pipeline?

<details>
<summary>View Detailed Solution</summary>

1. **Forming $X^T X$:**
   $X \in \mathbb{R}^{n \times d}$. The Gram matrix $X^T X$ is of size $d \times d$. Taking advantage of symmetry, we only need to compute the upper triangle ($\frac{d(d+1)}{2} \approx \frac{1}{2} d^2$ entries).
   Each entry is a dot product of two vectors of length $n$, requiring $n$ multiplications and $n$ additions ($2n$ FLOPs).
   $$\text{FLOPs}(X^T X) \approx \frac{d^2}{2} \times (2n) = n d^2$$
   Substituting $n = 2 \times 10^6$ and $d = 200$:
   $$\text{FLOPs}(X^T X) = 2 \times 10^6 \times 200^2 = 2 \times 10^6 \times 40,000 = 8.0 \times 10^{10} \text{ FLOPs} \quad (80 \text{ GFLOPs})$$

2. **Cholesky Factorization & Back-substitution:**
   Factorizing a $200 \times 200$ symmetric matrix takes $\frac{1}{3} d^3$ FLOPs:
   $$\text{FLOPs}(\text{Cholesky}) = \frac{1}{3} (200)^3 = \frac{8,000,000}{3} \approx 2.67 \times 10^6 \text{ FLOPs} \quad (2.67 \text{ MFLOPs})$$

3. **Bottleneck Identification:**
   $$\frac{\text{FLOPs}(X^T X)}{\text{FLOPs}(\text{Solve})} = \frac{8.0 \times 10^{10}}{2.67 \times 10^6} \approx 30,000\times$$
   Forming $X^T X$ consumes **$99.997\%$** of total execution time. The matrix factorization step is virtually instantaneous. Therefore, optimizing OLS for large $n$ requires optimizing parallel matrix multiplication (BLAS Level 3 `dgemm` / `dsyrk`) across CPU cores or GPUs, not the linear system solver.
</details>

---

### Drill 3: Numerical Precision Breakdown Drill
**Question:** A junior engineer reports that their feature matrix $X$ has singular values $\sigma_{\max} = 10^4$ and $\sigma_{\min} = 10^{-4}$. They plan to use `np.linalg.inv(X.T @ X)`. Explain mathematically whether the resulting weights can be trusted in standard IEEE 754 `float64` precision.

<details>
<summary>View Detailed Solution</summary>

1. Compute the condition number of the design matrix $X$:
   $$\kappa(X) = \frac{\sigma_{\max}(X)}{\sigma_{\min}(X)} = \frac{10^4}{10^{-4}} = 10^8$$
2. Compute the condition number of the Gram matrix $X^T X$:
   $$\kappa(X^T X) = (\kappa(X))^2 = (10^8)^2 = 10^{16}$$
3. Analyze IEEE 754 double-precision (`float64`) bounds:
   A standard 64-bit float has a 53-bit significand, giving $\epsilon_{\text{mach}} \approx 2.22 \times 10^{-16}$.
   The number of accurate decimal digits in the solution $w$ can fall as low as:
   $$\text{Digits of Accuracy} \gtrsim \log_{10}(1 / \epsilon_{\text{mach}}) - \log_{10}(\kappa(X^T X)) \approx 16 - 16 = 0$$
   This is a worst-case rule of thumb, not a forecast: on the Longley data in section 5 it predicts nothing left ($\kappa(X^T X) = 2.4 \times 10^{19}$) while the normal equations still kept 7.4 digits, because the loss depends on the particular data. What the rule gives you is a reason not to bet on it.
4. **Conclusion:**
   The weights cannot be trusted: the inversion may lose all 16 significant digits, and nothing in its output tells you whether it did. The engineer must either:
   - Use QR decomposition or `np.linalg.lstsq` ($\kappa(R) = 10^8$, which can still preserve about 8 digits),
   - Apply Ridge regularization (Module 03), or
   - Identify and eliminate the collinear features causing $\sigma_{\min} = 10^{-4}$.
</details>

## Further Reading and Sources

- [Anscombe, "Graphs in Statistical Analysis", *The American Statistician* 27(1):17 to 21 (1973)](https://doi.org/10.1080/00031305.1973.10478966): the four datasets of section 1. The numbers in the lesson's program were checked against the published statistics (slope 0.50, intercept 3.00, $R^2$ 0.67); the record was confirmed through Crossref. [Anscombe's quartet (Wikipedia)](https://en.wikipedia.org/wiki/Anscombe%27s_quartet) tabulates them.
- [Longley, "An Appraisal of Least Squares Programs for the Electronic Computer from the Point of View of the User", *Journal of the American Statistical Association* 62(319):819 to 841 (1967)](https://doi.org/10.1080/01621459.1967.10500896): the origin of the Longley data (Crossref-confirmed record).
- [NIST Statistical Reference Datasets: Longley](https://www.itl.nist.gov/div898/strd/lls/data/Longley.shtml) and [Wampler 1](https://www.itl.nist.gov/div898/strd/lls/data/Wampler1.shtml): the data and the certified answers used in section 5 (read directly from NIST's data files; NIST lists both at the "higher" level of difficulty). Wampler 1 is the degree-5 row of the table.
- [Wampler, "A Report on the Accuracy of Some Widely Used Least Squares Computer Programs", *Journal of the American Statistical Association* 65(330):549 to 565 (1970)](https://doi.org/10.1080/01621459.1970.10481103): the polynomial test problems (Crossref-confirmed record).
- [Koenker and Bassett, "Robust Tests for Heteroscedasticity Based on Regression Quantiles", *Econometrica* 50(1):43 to 61 (1982)](https://doi.org/10.2307/1912528) and the [statsmodels documentation of the Engel dataset](https://www.statsmodels.org/stable/datasets/generated/engel.html): the 235 households of section 4 and Workflow 1.
- [Efron, Hastie, Johnstone and Tibshirani, "Least angle regression", *The Annals of Statistics* 32(2):407 to 499 (2004)](https://doi.org/10.1214/009053604000000067) and the [scikit-learn toy datasets page](https://scikit-learn.org/stable/datasets/toy_dataset.html): the diabetes data of Workflow 3.
- [`numpy.linalg.lstsq`](https://numpy.org/doc/stable/reference/generated/numpy.linalg.lstsq.html), [`sklearn.linear_model.LinearRegression`](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.LinearRegression.html) and the [statsmodels regression guide](https://www.statsmodels.org/stable/regression.html): the library routines used in the workflows.
- [Gauss-Markov theorem (Wikipedia)](https://en.wikipedia.org/wiki/Gauss%E2%80%93Markov_theorem): the assumptions and the statement proved in section 3.

## Cheat Sheet

> [!cheatsheet] Least squares and the normal equation
> ### The moves
> - Minimise $\lVert y - Xw \rVert^2$: the residual is orthogonal to every column of $X$, so $X^T X w = X^T y$.
> - Add a column of ones for the intercept; $P = X(X^T X)^{-1}X^T$ is the hat matrix, $\hat y = Py$.
> - Solve with `np.linalg.lstsq` or QR on scaled columns, not by inverting $X^T X$.
> - Leverage $h_i = P_{ii}$: $0 \le h_i \le 1$, $\sum_i h_i = d$, $\text{Var}(e_i) = \sigma^2(1 - h_i)$.
> - Report the condition number $\kappa$ with the fit.
>
> ### Decide
> - Columns on similar scales and $\kappa$ small: the normal equations are the fastest and just as accurate.
> - Very different scales or near-collinear columns: scale first, then `lstsq` or QR.
> - $\kappa$ still huge after scaling: drop or combine columns, or regularise (module 03).
> - Residual funnel or runs of one sign: transform, weight, or move to a time-series model.
> - Leverage above $2d/n$: look at that point before you trust the line.
>
> ### Numbers worth remembering
> - Five points: slope 0.90, intercept 1.30, RSS 1.90, $R^2$ 0.81; the residuals sum to exactly 0.
> - Anscombe's four sets: slope 0.50, intercept 3.00, $R^2$ 0.67 in all four.
> - Engel, 235 households: food $= 147 + 0.485\,\text{income}$, $R^2$ 0.83; residual spread 48, 75 and 173 across income thirds.
> - Longley (NIST): normal equations 7.4 correct digits, QR 13.0.
> - Polynomial degree 8: the normal equations keep 0.0 digits, QR 5.8.
>
> ### Traps
> - Inverting $X^T X$ squares the condition number and throws digits away.
> - No intercept column: the line is forced through the origin.
> - A high $R^2$ says nothing about the shape: Anscombe's four sets all give 0.67.
> - Judging a fit on the data it was fitted to.
> - Reading a coefficient as a lever you can pull.
>
> ### Before you ship
> - [ ] Plot the data and the residuals against the fitted values.
> - [ ] Print $\kappa$ and pick the solver from it.
> - [ ] Check the leverage of each point against $2d/n$.
> - [ ] Score the fit on held-out data, not on the training rows.

## Next

Continue to **[Module 01: Gradient Descent and Conditioning for Linear Regression](../01-gradient-descent-for-linear-regression/README.md)**, which finds the same line by walking down the bowl of section 1.2 instead of jumping to the bottom, and shows why the conditioning that cost this module its digits also decides how fast that walk is.

[← Previous Module](../../02-math-for-machine-learning/09-capstone-gradient-descent-from-scratch/README.md) | [Track Overview](../README.md) | [Next Module →](../01-gradient-descent-for-linear-regression/README.md)
