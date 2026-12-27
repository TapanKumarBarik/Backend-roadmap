# Convex Sets and Convex Functions

<!-- hero: hld -->
**Track 12: Optimisation for ML · Lesson 2 of 8** · Prerequisites: [Optimisation Problems and What Makes Them Hard](../00-optimisation-problems-and-what-makes-them-hard/README.md)

> [!sixty]
> 1. **A convex set contains every line segment between its points.** Formally, $x, y \in \mathcal{C} \implies \lambda x + (1-\lambda)y \in \mathcal{C}$ for all $\lambda \in [0, 1]$—think of hyperplanes, half-spaces, and norm balls.
> 2. **A convex function lies below its chords.** Equivalently, its epigraph is a convex set, its first-order tangent lies below the graph, and (when twice differentiable) its Hessian is positive semidefinite ($\nabla^2 f(x) \succeq 0$).
> 3. **Convexity turns local minima into global minima.** On a convex problem, any local minimum is automatically a global minimum, eliminating suboptimal basins.
> 4. **Strong convexity ($\mu I \preceq \nabla^2 f$) guarantees a unique minimiser.** Adding $\frac{\mu}{2}\|\theta\|_2^2$ to any convex loss makes the solution unique and accelerates convergence.
> 5. **Convexity is preserved under non-negative sums, composition with affine maps, and pointwise maxima.** This calculus lets you prove complex ML losses (hinge, log-loss, elastic net) are convex in seconds.

## Roadmap

When an ML loss function is convex, you can guarantee that every run of your solver (up to tolerance) finds the exact same optimal objective value regardless of random weight initialisation. When it is not, you are at the mercy of initialisation, learning-rate schedules, and local basins.

After this lecture you will be able to:
- Verify whether a constraint set $\mathcal{C}$ is convex using the segment test and convexity-preserving set operations.
- Apply the zero-order (chord), first-order (tangent), and second-order (Hessian PSD) tests for convex and $\mu$-strongly convex functions.
- Prove why every local minimum of a convex function on a convex set is a global minimum.
- Use convexity-preserving rules to classify ML losses including MSE, Logistic Loss, Hinge Loss, and Elastic Net.

> [!key]
> Convexity means every tangent hyperplane is a global lower bound on the function, which forces any stationary point ($\nabla f(x^*) = 0$) to be a global minimum.

<!-- play: ml-opt-step-lab -->

---

## Why This Matters

In production tabular ML and linear/kernel systems, teams often choose between two loss formulations that look similar on paper—for example, logistic loss vs. 0-1 loss, or hinge loss vs. ramp loss. The 0-1 loss and ramp loss are non-convex: finding their global minimum over a linear classifier is NP-hard. By replacing them with convex surrogates (logistic loss or hinge loss), training drops from intractable combinatorial search to polynomial-time optimisation with a certificate of global optimality.

---

## 1. Architectural & Mathematical Foundations

### 1.1 Convex Sets

A set $\mathcal{C} \subseteq \mathbb{R}^d$ is **convex** if for any $x, y \in \mathcal{C}$ and any $\lambda \in [0, 1]$:
$$\lambda x + (1 - \lambda) y \in \mathcal{C}$$

Key convex sets in ML:
- **Affine sets & hyperplanes:** $\{x : a^T x = b\}$.
- **Half-spaces:** $\{x : a^T x \le b\}$ (linear classification and SVM constraints).
- **Norm balls:** $\{x : \|x - x_0\|_p \le r\}$ for $p \ge 1$ ($\ell_1$ diamond, $\ell_2$ sphere, $\ell_\infty$ box).
- **Intersections:** Any intersection $\bigcap_\alpha \mathcal{C}_\alpha$ of convex sets is convex—which is why polyhedra $\{x : Ax \le b\}$ are always convex.

### 1.2 Three Equivalent Tests for Convex Functions

A function $f: \mathcal{C} \to \mathbb{R}$ (with $\mathcal{C}$ convex) is **convex** if it passes any of these equivalent tests (when differentiable/twice-differentiable):

1. **Zero-order (Chord / Jensen's inequality):** For all $x, y \in \mathcal{C}$ and $\lambda \in [0, 1]$:
   $$f(\lambda x + (1-\lambda)y) \le \lambda f(x) + (1-\lambda)f(y)$$
2. **First-order (Tangent lower bound, for differentiable $f$):** For all $x, y \in \mathcal{C}$:
   $$f(y) \ge f(x) + \nabla f(x)^T (y - x)$$
3. **Second-order (Positive Semidefinite Hessian, for $C^2$ $f$):** For all $x \in \text{int}(\mathcal{C})$:
   $$\nabla^2 f(x) \succeq 0 \quad (\text{i.e., } v^T \nabla^2 f(x) v \ge 0 \;\forall v \in \mathbb{R}^d)$$

A function $f$ is **strictly convex** if the chord inequality is strict for $x \ne y, \lambda \in (0, 1)$, and **$\mu$-strongly convex** ($\mu > 0$) if $f(x) - \frac{\mu}{2}\|x\|_2^2$ is convex, i.e., $\nabla^2 f(x) \succeq \mu I$.

```mermaid
flowchart TD
    Test["Test Convexity of f"] --> Diff{"Twice differentiable?"}
    Diff -->|"Yes"| Hess["Check Hessian H(x) >= 0\n(all eigenvalues >= 0)"]
    Diff -->|"No (kinks)"| Rules["Use Composition Rules:\nnon-neg sum, max, affine map"]
    Hess --> Strong{"All eigenvalues\n>= mu > 0?"}
    Strong -->|"Yes"| Unique["mu-Strongly Convex:\nUnique global minimum"]
    Strong -->|"No"| Global["Convex:\nEvery local min is global"]
```

> [!model]
> Think of a convex function as a **bowl**: wherever you place a flat plank tangent to the inner surface (the first-order Taylor approximation), the entire bowl stays on or above the plank. At the bottom where the plank is horizontal ($\nabla f(x^*) = 0$), nowhere else in the bowl can dip below it.

### 1.3 Proof: Local Minimum $\implies$ Global Minimum

Suppose $f$ is convex on a convex set $\mathcal{C}$ and $x^* \in \mathcal{C}$ is a local minimum, but not a global minimum. Then there exists $y \in \mathcal{C}$ with $f(y) < f(x^*)$. For any small $\lambda \in (0, 1]$, the point $z_\lambda = (1-\lambda)x^* + \lambda y$ lies in $\mathcal{C}$ (convexity of $\mathcal{C}$) and approaches $x^*$ as $\lambda \to 0^+$. By convexity of $f$:
$$f(z_\lambda) \le (1 - \lambda)f(x^*) + \lambda f(y) = f(x^*) + \lambda(f(y) - f(x^*)) < f(x^*)$$
This contradicts $x^*$ being a local minimum in any $\epsilon$-ball around $x^*$. Therefore, **every local minimum is a global minimum**.

### 1.4 Hand-Worked Numeric Example: Proving Logistic Loss is Convex

Consider the 1D binary logistic loss for a single sample with margin $z = y w^T x$:
$$\ell(z) = \ln(1 + e^{-z})$$

1. **First derivative:**
   $$\ell'(z) = \frac{-e^{-z}}{1 + e^{-z}} = -\frac{1}{1 + e^z} = \sigma(-z) - 1 + 0 = -\sigma(-z)$$
2. **Second derivative:**
   $$\ell''(z) = \frac{e^{-z}}{(1 + e^{-z})^2} = \sigma(z)(1 - \sigma(z))$$
3. **Numeric check at $z = 1.0$:**
   $\sigma(1.0) = \frac{1}{1 + e^{-1}} \approx 0.7311$, so $\ell''(1.0) \approx 0.7311 \times 0.2689 = 0.1966 > 0$.

Since $\sigma(z) \in (0, 1)$ for all $z \in \mathbb{R}$, $\ell''(z) > 0$ everywhere. For a full dataset $\mathcal{L}(w) = \frac{1}{N}\sum_{i=1}^N \ln(1 + e^{-y_i x_i^T w})$, the Hessian is:
$$\nabla^2 \mathcal{L}(w) = \frac{1}{N}\sum_{i=1}^N \sigma(y_i x_i^T w)\big(1 - \sigma(y_i x_i^T w)\big) x_i x_i^T \succeq 0$$
It is a non-negative weighted sum of rank-1 PSD matrices $x_i x_i^T$, proving $\mathcal{L}(w)$ is **convex** in $w$.

> [!pitfall]
> **Assuming $\nabla^2 f(x) \succ 0$ is required for convexity.** A function like $f(x) = |x|$ or $f(x) = \max(0, 1 - z)$ (hinge loss) is convex even though it is not twice differentiable everywhere. Conversely, $f(x) = x^4$ has $f''(0) = 0$ yet is still strictly convex.

### 1.5 Comparison of Common ML Loss Functions

| Loss Function | Formula | Convex? | Strictly/Strongly Convex? | Smooth? |
|---|---|---|---|---|
| Squared Error | $\frac{1}{2}(y - w^T x)^2$ | Yes | Strongly iff $X^T X \succ 0$ | Yes |
| Logistic Loss | $\ln(1 + e^{-y w^T x})$ | Yes | No (flat as $z \to \infty$) | Yes |
| Hinge Loss | $\max(0, 1 - y w^T x)$ | Yes | No | No (kink at $z=1$) |
| Elastic Net | $\text{MSE} + \lambda_1 \|w\|_1 + \frac{\lambda_2}{2}\|w\|_2^2$ | Yes | $\lambda_2$-strongly convex | No (if $\lambda_1 > 0$) |
| 0-1 Loss | $\mathbb{I}(y w^T x < 0)$ | No | No | No |

---

## 2. Production Implementation & Try It Live

### Try It Live (Browser Python)

Run this pure-Python script to empirically verify (1) Jensen's chord inequality on convex $\ell(z) = \ln(1 + e^{-z})$ vs. non-convex sigmoid-MSE $(1 - \sigma(z))^2$, and (2) the first-order tangent lower bound:

```python
import math
import random

random.seed(42)

def sigmoid(z):
    return 1.0 / (1.0 + math.exp(-z))

def log_loss(z):
    return math.log(1.0 + math.exp(-z))

def log_loss_grad(z):
    return -sigmoid(-z)

def nonconvex_loss(z):
    return (1.0 - sigmoid(z)) ** 2

def check_jensen(fn, trials=200):
    violations = 0
    for _ in range(trials):
        x = random.uniform(-4.0, 4.0)
        y = random.uniform(-4.0, 4.0)
        lam = random.random()
        lhs = fn(lam * x + (1.0 - lam) * y)
        rhs = lam * fn(x) + (1.0 - lam) * fn(y)
        if lhs > rhs + 1e-12:
            violations += 1
    return violations

print("Jensen violations (log_loss)      :", check_jensen(log_loss))
print("Jensen violations (nonconvex_loss):", check_jensen(nonconvex_loss))

# Verify first-order tangent lower bound for log_loss: f(y) >= f(x) + f'(x)(y - x)
tangent_violations = 0
for _ in range(200):
    x = random.uniform(-4.0, 4.0)
    y = random.uniform(-4.0, 4.0)
    if log_loss(y) + 1e-12 < log_loss(x) + log_loss_grad(x) * (y - x):
        tangent_violations += 1
print("First-order lower-bound violations:", tangent_violations)
```

---

## 3. Common Pitfalls & Case Study

### Case Study: Non-Convex Calibration Loss in Ad-Tech Bidding
An ad-tech team trained a linear bid-calibration model by directly minimising squared error on sigmoid predictions, $\sum_i (y_i - \sigma(w^T x_i))^2$, instead of cross-entropy. In offline A/B replays, two training runs with identical data but different random seeds converged to weights differing by $35\%$ in validation calibration error.

- **Root Cause:** Unlike $\ln(1 + e^{-z})$, the function $z \mapsto (1 - \sigma(z))^2$ is **non-convex**: for large negative margins, its second derivative turns negative, creating flat plateaus and local traps where gradient descent stalls.
- **Fix:** Switching to binary cross-entropy (logistic loss) restored convexity, eliminated seed-to-seed variance, and cut training epochs by $4\times$.

### Common Pitfalls
1. **Taking the union of convex sets:** While the *intersection* of convex sets is always convex, the *union* of two convex sets is generally **not** convex (e.g., $\ell_0$ sparsity constraints $\{w : \|w\|_0 \le k\}$ are unions of subspaces and are non-convex).
2. **Composing convex functions carelessly:** If $f$ and $g$ are convex, $f(g(x))$ is **not** automatically convex unless $f$ is also non-decreasing.
3. **Forgetting that convexity is coordinate-dependent:** A function convex in $w$ can become non-convex after a nonlinear reparameterisation (e.g., $w = u \odot v$ in matrix factorisation).

---

> [!cheatsheet] Convex Sets & Functions — Master Cheat Sheet
> ### 1. Convexity Tests
> - **Set:** $\lambda x + (1-\lambda)y \in \mathcal{C}$ for all $x,y \in \mathcal{C}, \lambda \in [0,1]$.
> - **Chord (0th-order):** $f(\lambda x + (1-\lambda)y) \le \lambda f(x) + (1-\lambda)f(y)$.
> - **Tangent (1st-order):** $f(y) \ge f(x) + \nabla f(x)^T(y - x)$.
> - **Hessian (2nd-order):** $\nabla^2 f(x) \succeq 0$ (and $\succeq \mu I$ for $\mu$-strong convexity).
>
> ### 2. Convexity-Preserving Operations
> - Non-negative weighted sums: $\sum_k \alpha_k f_k(x)$ with $\alpha_k \ge 0$.
> - Composition with affine map: $f(Ax + b)$.
> - Pointwise maximum: $\max_k f_k(x)$ (proves hinge loss is convex).
>
> ### 3. Verification Checklist
> - [ ] Check if all constraint sets are half-spaces, hyperplanes, or norm balls ($p \ge 1$)
> - [ ] Verify PSD Hessian or convexity-preserving rules for the loss
> - [ ] Add $\frac{\mu}{2}\|w\|_2^2$ if uniqueness or strong convexity is required

---

## Interview questions

> [!interview]
> **Prove that every local minimum of a convex function $f$ on a convex set $\mathcal{C}$ is a global minimum.**  
> Assume by contradiction that $x^* \in \mathcal{C}$ is a local minimum but there exists $y \in \mathcal{C}$ with $f(y) < f(x^*)$. For any $\lambda \in (0, 1]$, $z_\lambda = (1-\lambda)x^* + \lambda y \in \mathcal{C}$ by set convexity. By function convexity, $f(z_\lambda) \le (1-\lambda)f(x^*) + \lambda f(y) < f(x^*)$. Taking $\lambda \to 0^+$ puts $z_\lambda$ inside any $\epsilon$-neighbourhood of $x^*$ with strictly lower value, contradicting local minimality.

> [!interview]
> **Why is the Hinge Loss $\max(0, 1 - y w^T x)$ convex even though it is not differentiable at $y w^T x = 1$?**  
> Both $0$ and $1 - y w^T x$ are affine (hence convex) functions of $w$. Because the pointwise maximum of any family of convex functions is convex, $\max(0, 1 - y w^T x)$ is convex everywhere—differentiability is not required for convexity.

> [!interview]
> **What is the difference between strict convexity and $\mu$-strong convexity, and why does ML care?**  
> Strict convexity ($f(\lambda x + (1-\lambda)y) < \lambda f(x) + (1-\lambda)f(y)$) guarantees at most one global minimiser, but curvature can still flatten toward zero (e.g., $x^4$ at $0$). $\mu$-strong convexity ($\nabla^2 f(x) \succeq \mu I$ with $\mu > 0$) lower-bounds curvature everywhere by a quadratic bowl, guaranteeing a unique minimiser and linear (exponential) convergence for gradient descent.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Convex Sets & Functions Quiz](/practice/quiz/ml-opt-convex-sets-and-functions/).

<details>
<summary><strong>1. Which set is NOT convex in $\mathbb{R}^d$?</strong></summary>

The $\ell_0$ sparsity set $\{w \in \mathbb{R}^d : \|w\|_0 \le 1\}$, because the midpoint of $(1, 0)$ and $(0, 1)$ is $(0.5, 0.5)$ which has $\|w\|_0 = 2 > 1$.
</details>

<details>
<summary><strong>2. What does the first-order convexity condition $f(y) \ge f(x) + \nabla f(x)^T(y-x)$ mean geometrically?</strong></summary>

The tangent hyperplane at any point $x$ is a global under-estimator of $f$ across its entire domain.
</details>

<details>
<summary><strong>3. True or False: The union of two convex sets is always convex.</strong></summary>

**False.** Only the *intersection* of convex sets is guaranteed to be convex.
</details>

<details>
<summary><strong>4. Why is the logistic regression Hessian $\frac{1}{N}\sum_i p_i(1-p_i)x_i x_i^T$ always positive semidefinite?</strong></summary>

Each $p_i(1 - p_i) > 0$ and each outer product $x_i x_i^T$ is positive semidefinite ($v^T x_i x_i^T v = (v^T x_i)^2 \ge 0$).
</details>

<details>
<summary><strong>5. What happens to the convexity of $f(w)$ when you add $\frac{\lambda}{2}\|w\|_2^2$ with $\lambda > 0$?</strong></summary>

It becomes $\lambda$-strongly convex, guaranteeing a unique global minimiser.
</details>

<details>
<summary><strong>6. If $f$ and $g$ are convex, when is $f(g(x))$ guaranteed to be convex?</strong></summary>

When $f$ is both convex and non-decreasing (for scalar $g$).
</details>

## Summary

- **Convex Sets:** Closed under convex combinations; intersections, half-spaces, and $p \ge 1$ norm balls are convex.
- **Convex Functions:** Characterised by chords above the graph, tangents below the graph, and PSD Hessians ($\nabla^2 f \succeq 0$).
- **Global Guarantee:** Every local minimum of a convex problem is a global minimum; strong convexity ensures uniqueness.
- **Up Next:** [Gradient Descent: Convergence and Step Sizes](../02-gradient-descent-convergence-and-step-sizes/README.md) uses smoothness ($L$) and strong convexity ($\mu$) to prove exact convergence rates.

---

Previous: [Optimisation Problems and What Makes Them Hard](../00-optimisation-problems-and-what-makes-them-hard/README.md) · Next: [Gradient Descent: Convergence and Step Sizes](../02-gradient-descent-convergence-and-step-sizes/README.md) · Track overview: [Track: Optimisation for ML](../README.md)
