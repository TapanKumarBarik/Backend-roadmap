# Optimisation Problems and What Makes Them Hard

<!-- hero: hld -->
**Track 12: Optimisation for ML · Lesson 1 of 8** · Prerequisites: [Track 02: Math for Machine Learning](../../02-math-for-machine-learning/README.md) and [Track 12 Overview](../README.md)

> [!sixty]
> 1. **Every ML training run is a mathematical programme.** You choose decision variables $\theta \in \mathbb{R}^d$ to minimise an objective $f(\theta)$ subject to equality constraints $h_i(\theta) = 0$ and inequality constraints $g_j(\theta) \le 0$.
> 2. **Global vs. local optimality separates tractable from NP-hard problems.** When $f$ is convex over a convex feasible set, every local minimum is global; when non-convex, gradient descent can stall in suboptimal basins or saddle points.
> 3. **Ill-conditioning—not dimension alone—slows first-order training.** A high condition number $\kappa = \lambda_{\max}/\lambda_{\min}$ stretches level sets into narrow valleys where gradients point across the canyon rather than toward the minimum.
> 4. **Non-smoothness breaks naive gradient updates.** Objectives with $\ell_1$ penalties or ReLU kinks lack classical gradients at corners, requiring subgradients, proximal operators, or smooth surrogates.
> 5. **Where an ML problem sits dictates the solver.** Linear regression is unconstrained and strongly convex; SVMs are convex quadratic programmes; deep nets are high-dimensional, non-convex, and stochastic.

## Roadmap

Training a model in production is rarely about inventing a new loss function—it is about diagnosing why an optimiser stalls, diverges, or blows through a compute budget. Whether you are calibrating a credit-risk logistic model or fine-tuning a 70B transformer, the geometry of the optimisation problem determines which algorithms converge in minutes versus days.

After this lecture you will be able to:
- Formulate any supervised or constrained ML training task in standard optimisation form $(f, \mathcal{X}, g_i, h_j)$.
- Distinguish local minima, strict global minima, flat plateaus, and saddle points using first- and second-order geometry.
- Diagnose the three primary sources of optimisation hardness: non-convexity, ill-conditioning ($\kappa \gg 1$), and non-smoothness.
- Map classic ML models (OLS, Ridge, Lasso, Logistic Regression, SVM, Neural Networks) to their exact problem classes.

> [!key]
> Optimisation difficulty is governed by geometry—convexity, smoothness, and curvature conditioning—rather than parameter count alone.

<!-- play: ml-opt-step-lab -->

---

## Why This Matters

Consider a production ad-click prediction pipeline training a regularised logistic regression model on 50 million impressions with unscaled features: `user_age` in $[18, 90]$ and `lifetime_spend_cents` in $[0, 10^8]$. Even though logistic regression is strictly convex (with $\ell_2$ regularisation) and has a unique global minimum, gradient descent with a fixed learning rate either diverges on the high-curvature `lifetime_spend_cents` axis or crawls at $10^{-11}$ progress per epoch along `user_age`.

Teams routinely misdiagnose this conditioning failure as "the model needs more layers" or "Adam is broken," when the root cause is an objective whose Hessian condition number $\kappa$ exceeds $10^{12}$. Understanding the anatomy of an optimisation problem lets you fix the geometry—via feature scaling, reparameterisation, or convex relaxation—before throwing more GPUs at the problem.

---

## 1. Architectural & Mathematical Foundations

### 1.1 Standard Form of an Optimisation Problem

An optimisation problem in $\mathbb{R}^d$ is specified by an objective function $f: \mathbb{R}^d \to \mathbb{R}$, decision variables $\theta \in \mathbb{R}^d$, inequality constraints $g_i(\theta) \le 0$ ($i = 1, \dots, m$), and equality constraints $h_j(\theta) = 0$ ($j = 1, \dots, p$):

$$\begin{aligned}
\min_{\theta \in \mathbb{R}^d} \quad & f(\theta) \\
\text{subject to} \quad & g_i(\theta) \le 0, \quad i = 1, \dots, m \\
& h_j(\theta) = 0, \quad j = 1, \dots, p
\end{aligned}$$

The **feasible set** is $\mathcal{C} = \{ \theta \in \mathcal{D} : g_i(\theta) \le 0 \;\forall i,\; h_j(\theta) = 0 \;\forall j \}$, where $\mathcal{D} = \text{dom}(f) \cap \bigcap_i \text{dom}(g_i) \cap \bigcap_j \text{dom}(h_j)$. If $\mathcal{C} = \emptyset$, the problem is **infeasible**; if $f(\theta)$ can be driven to $-\infty$ over $\mathcal{C}$, it is **unbounded below**.

```mermaid
flowchart TD
    Problem["Optimisation Problem (f, C)"] --> Convex{"Is f convex and\nC convex?"}
    Convex -->|"Yes"| Smooth{"Is f smooth\n(L-Lipschitz grad)?"}
    Convex -->|"No"| NonConvex["Non-Convex Landscape\n(Local minima & saddles)"]
    Smooth -->|"Yes"| Cond{"Condition number\nkappa = L / mu?"}
    Smooth -->|"No"| Subgrad["Non-Smooth Convex\n(Subgradients / Proximal)"]
    Cond -->|"kappa small"| Fast["Fast Linear Convergence\n(GD / L-BFGS)"]
    Cond -->|"kappa >> 1"| Slow["Ill-Conditioned Valley\n(Preconditioning / Momentum)"]
```

> [!model]
> Think of an optimisation problem as **hiking a mountain range in thick fog**: the objective $f(\theta)$ is your altitude, the constraints $\mathcal{C}$ are fenced-off cliffs you cannot cross, convexity means the entire range is a single giant bowl with no false valleys, and the condition number $\kappa$ is how narrow and steep-walled the canyon is.

### 1.2 Local vs. Global Minima and Saddle Points

Let $\theta^* \in \mathcal{C}$ be a feasible point:
- **Global minimum:** $f(\theta^*) \le f(\theta)$ for all $\theta \in \mathcal{C}$.
- **Local minimum:** There exists $\epsilon > 0$ such that $f(\theta^*) \le f(\theta)$ for all $\theta \in \mathcal{C}$ with $\|\theta - \theta^*\|_2 \le \epsilon$.
- **Strict local minimum:** $f(\theta^*) < f(\theta)$ for all feasible $\theta \ne \theta^*$ in that $\epsilon$-ball.
- **Saddle point:** For unconstrained smooth $f$, a stationary point ($\nabla f(\theta^*) = 0$) where the Hessian $\nabla^2 f(\theta^*)$ has both strictly positive and strictly negative eigenvalues—meaning $f$ curves upward in some directions and downward in others.

### 1.3 Hand-Worked Numeric Example: Local vs. Global & Conditioning

Consider the 1D non-convex quartic objective:
$$f(\theta) = \frac{1}{4}\theta^4 - \frac{1}{3}\theta^3 - \theta^2 + 2$$

1. **Stationary points** ($\nabla f(\theta) = 0$):
   $$f'(\theta) = \theta^3 - \theta^2 - 2\theta = \theta(\theta - 2)(\theta + 1) = 0 \implies \theta \in \{-1, 0, 2\}$$
2. **Second-derivative classification** ($f''(\theta) = 3\theta^2 - 2\theta - 2$):
   - At $\theta = -1$: $f''(-1) = 3(1) - 2(-1) - 2 = 3 > 0$ (local minimum), with $f(-1) = \frac{1}{4} + \frac{1}{3} - 1 + 2 = 1.5833$.
   - At $\theta = 0$: $f''(0) = -2 < 0$ (local maximum), with $f(0) = 2.0$.
   - At $\theta = 2$: $f''(2) = 12 - 4 - 2 = 6 > 0$ (local minimum), with $f(2) = 4 - \frac{8}{3} - 4 + 2 = -0.6667$.

Thus $\theta = -1$ is a **strict local minimum** ($f = 1.5833$) separated from the **global minimum** at $\theta = 2$ ($f = -0.6667$) by a barrier at $\theta = 0$ ($f = 2.0$). Gradient descent initialised at $\theta_0 = -1.5$ converges to $\theta = -1$ and never escapes.

Now consider a 2D convex quadratic with condition number $\kappa$:
$$q(w_1, w_2) = \frac{1}{2}(w_1^2 + 100 w_2^2)$$
The Hessian is $H = \text{diag}(1, 100)$, so $\lambda_{\min} = 1$, $\lambda_{\max} = 100$, and $\kappa = \frac{100}{1} = 100$. At $(w_1, w_2) = (10, 1)$, the gradient is $\nabla q = (10, 100)^T$: it points almost $10\times$ more strongly along $w_2$ than toward the true minimum $(0, 0)$, causing zig-zagging across the narrow valley.

> [!pitfall]
> **Confusing zero gradient with a global minimum.** In non-convex problems, $\nabla f(\theta) = 0$ is only a necessary condition for an unconstrained local extremum—it holds equally at local maxima, suboptimal local minima, and saddle points.

### 1.4 Where ML Problems Sit

| ML Problem | Objective $f(\theta)$ | Constraints $\mathcal{C}$ | Convex? | Smooth? | Typical Hardness |
|---|---|---|---|---|---|
| Ordinary Least Squares | $\frac{1}{2}\|X\theta - y\|_2^2$ | Unconstrained ($\mathbb{R}^d$) | Yes | Yes | Ill-conditioned when $X^T X$ is near-singular |
| Ridge Regression | $\frac{1}{2}\|X\theta - y\|_2^2 + \frac{\lambda}{2}\|\theta\|_2^2$ | Unconstrained ($\mathbb{R}^d$) | Strongly | Yes | Well-conditioned for large $\lambda$ |
| Lasso Regression | $\frac{1}{2}\|X\theta - y\|_2^2 + \lambda\|\theta\|_1$ | Unconstrained ($\mathbb{R}^d$) | Yes | No | Non-smooth corners at $\theta_j = 0$ |
| Logistic Regression | $\sum_i \log(1 + e^{-y_i x_i^T\theta})$ | Unconstrained ($\mathbb{R}^d$) | Yes | Yes | Flat tails if classes are linearly separable |
| Hard-Margin SVM (Primal) | $\frac{1}{2}\|w\|_2^2$ | $y_i(w^T x_i + b) \ge 1$ | Strongly | Yes | $N$ linear inequality constraints |
| Deep Neural Network | $\frac{1}{N}\sum_i \ell(f_\theta(x_i), y_i)$ | Unconstrained ($\mathbb{R}^d$) | No | Piece-wise | Saddle points, symmetries, stochastic noise |

---

## 2. Production Implementation & Try It Live

### Try It Live (Browser Python)

Run this pure-Python experiment to compare how gradient descent behaves on (1) the non-convex quartic from two starting points, and (2) an ill-conditioned 2D quadratic ($\kappa = 100$) versus a well-conditioned one ($\kappa = 2$):

```python
def quartic_f(x):
    return 0.25 * x**4 - (1.0 / 3.0) * x**3 - x**2 + 2.0

def quartic_grad(x):
    return x**3 - x**2 - 2.0 * x

def gd_1d(x0, lr=0.1, steps=40):
    x = x0
    for _ in range(steps):
        x -= lr * quartic_grad(x)
    return x, quartic_f(x)

for start in (-1.5, 0.5):
    x_end, f_end = gd_1d(start)
    print(f"Quartic start={start:+.1f} -> x={x_end:+.4f}, f(x)={f_end:+.4f}")

def gd_2d_quad(kappa, steps=50):
    # q(w1, w2) = 0.5 * (w1^2 + kappa * w2^2), optimal lr = 2 / (1 + kappa)
    lr = 1.8 / (1.0 + kappa)
    w1, w2 = 10.0, 1.0
    for _ in range(steps):
        w1 -= lr * w1
        w2 -= lr * (kappa * w2)
    loss = 0.5 * (w1**2 + kappa * w2**2)
    return w1, w2, loss

for k in (2.0, 100.0):
    w1, w2, loss = gd_2d_quad(k)
    print(f"Quad kappa={k:5.1f} after 50 steps -> w=({w1:.4f}, {w2:.4f}), loss={loss:.6f}")
```

---

## 3. Common Pitfalls & Case Study

### Case Study: Unscaled Features Breaking Logistic Regression Convergence
A fraud-scoring team replaced a tree model with $\ell_2$-regularised logistic regression for sub-millisecond inference. They fed raw features—`tx_amount_cents` (std $\approx 45{,}000$) and `account_age_days` (std $\approx 180$)—into a custom SGD trainer with learning rate $\eta = 10^{-3}$. Training loss exploded to `NaN` on iteration 4.

- **Root Cause:** The Lipschitz constant $L$ of the logistic gradient scales with $\frac{1}{4}\|X\|_2^2 / N$. Because `tx_amount_cents` had variance $\sim 2 \times 10^9$, the curvature along that coordinate exceeded $1/\eta$, violating the stability bound $\eta < 2/L$.
- **Fix:** Standardising every numerical feature to zero mean and unit variance reduced $\kappa$ from $\sim 10^8$ to $14.2$, allowing $\eta = 0.1$ to converge to within $10^{-6}$ of the global optimum in 35 iterations.

### Common Pitfalls
1. **Ignoring problem feasibility before tuning hyperparameters:** In constrained problems (e.g., fairness or budget constraints), verify that $\mathcal{C} \ne \emptyset$ before debugging the solver.
2. **Using smooth-solver assumptions on $\ell_1$ objectives:** Standard gradient descent oscillates around $\theta_j = 0$ on Lasso because $\|\theta\|_1$ is non-differentiable at zero; use proximal gradient (ISTA) or coordinate descent instead.
3. **Treating unregularised separable logistic regression as bounded:** When data is linearly separable, $\|\theta\|_2 \to \infty$ drives the loss toward $0$, so the problem has no finite minimiser without $\ell_2$ or $\ell_1$ regularisation.

---

> [!cheatsheet] Optimisation Problems & Hardness — Master Cheat Sheet
> ### 1. Problem Anatomy
> - **Standard Form:** $\min_\theta f(\theta)$ s.t. $g_i(\theta) \le 0$, $h_j(\theta) = 0$.
> - **Stationarity (Unconstrained Smooth):** $\nabla f(\theta^*) = 0$.
> - **Second-Order Classification:** $\nabla^2 f(\theta^*) \succ 0 \implies$ strict local min; mixed signs $\implies$ saddle point.
>
> ### 2. Three Sources of Hardness
> - **Non-Convexity:** Multiple local minima and saddle points; initialisation and noise matter.
> - **Ill-Conditioning ($\kappa = \lambda_{\max}/\lambda_{\min} \gg 1$):** Zig-zagging along high-curvature directions; slow progress along flat valleys.
> - **Non-Smoothness:** Kinks (ReLU, $|\theta|$) break classical gradients; requires subgradients or proximal steps.
>
> ### 3. Diagnostic Checklist
> - [ ] Check whether the objective and feasible set are convex before choosing a solver
> - [ ] Standardise features to bound the Hessian condition number $\kappa$
> - [ ] Add $\ell_2$ regularisation if separable data can push weights to infinity
> - [ ] Use proximal or subgradient methods when $\ell_1$ or hinge penalties are present

---

## Interview questions

> [!interview]
> **What is the condition number $\kappa$ of a smooth convex objective, and how does it affect gradient descent?**  
> For a twice-differentiable strongly convex function with Hessian eigenvalues bounded by $\mu \le \lambda_i(\nabla^2 f(\theta)) \le L$, the condition number is $\kappa = L / \mu \ge 1$. Gradient descent with optimal fixed step size $\eta = 2/(L+\mu)$ contracts error by $\left(\frac{\kappa - 1}{\kappa + 1}\right)^2$ per step, so the number of iterations to reach $\epsilon$-accuracy scales linearly with $\kappa$. When $\kappa \gg 1$, level sets form narrow ellipses and GD zig-zags across the steep walls.

> [!interview]
> **Why does unregularised logistic regression on linearly separable data have no finite minimiser?**  
> If a hyperplane $w^T x_i + b$ separates all classes with positive margin ($y_i(w^T x_i + b) > 0$), scaling $(w, b) \leftarrow c(w, b)$ as $c \to +\infty$ drives the cross-entropy loss $\sum_i \log(1 + e^{-c y_i (w^T x_i + b)}) \to 0$. Because the infimum $0$ is approached only at infinity, the problem is bounded below but has no finite minimiser unless a norm penalty (like $\frac{\lambda}{2}\|w\|_2^2$) or norm constraint is added.

> [!interview]
> **How do you distinguish a local minimum from a saddle point in $\mathbb{R}^d$?**  
> At a stationary point $\nabla f(\theta^*) = 0$, inspect the eigenvalues of the Hessian $\nabla^2 f(\theta^*)$. If all eigenvalues are strictly positive ($\nabla^2 f(\theta^*) \succ 0$), $\theta^*$ is a strict local minimum. If the Hessian has both strictly positive and strictly negative eigenvalues (an indefinite Hessian), $\theta^*$ is a strict saddle point: moving along eigenvectors with negative eigenvalues strictly decreases $f$.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Optimisation Problems & Hardness Quiz](/practice/quiz/ml-opt-problems-and-hardness/).

<details>
<summary><strong>1. What defines a feasible point $\theta$ in a constrained optimisation problem?</strong></summary>

A point $\theta$ in the domain of $f, g_i, h_j$ that satisfies all inequality constraints $g_i(\theta) \le 0$ and all equality constraints $h_j(\theta) = 0$.
</details>

<details>
<summary><strong>2. True or False: Every point where $\nabla f(\theta) = 0$ on a smooth unconstrained function is a local minimum.</strong></summary>

**False.** $\nabla f(\theta) = 0$ holds at local minima, local maxima, and saddle points.
</details>

<details>
<summary><strong>3. Which ML objective is convex but non-smooth?</strong></summary>

Lasso regression ($\frac{1}{2}\|X\theta - y\|_2^2 + \lambda\|\theta\|_1$), because $\|\theta\|_1$ is convex but not differentiable where any $\theta_j = 0$.
</details>

<details>
<summary><strong>4. If a quadratic objective has Hessian eigenvalues $\lambda_{\min} = 0.5$ and $\lambda_{\max} = 500$, what is its condition number $\kappa$?</strong></summary>

$\kappa = \lambda_{\max} / \lambda_{\min} = 500 / 0.5 = 1000$.
</details>

<details>
<summary><strong>5. Why does feature standardisation often speed up gradient descent on linear/logistic regression by orders of magnitude?</strong></summary>

It balances feature variances, shrinking the spread between $\lambda_{\max}$ and $\lambda_{\min}$ of $X^T X$ and dramatically reducing the condition number $\kappa$.
</details>

<details>
<summary><strong>6. For $f(\theta) = \frac{1}{4}\theta^4 - \frac{1}{3}\theta^3 - \theta^2 + 2$, why does gradient descent starting at $\theta_0 = -1.5$ fail to find the global minimum $\theta = 2$?</strong></summary>

It converges to the strict local minimum at $\theta = -1$, trapped by the local maximum barrier at $\theta = 0$.
</details>

## Summary

- **Mathematical Programming:** ML training minimises an objective $f(\theta)$ over a feasible set $\mathcal{C}$ defined by equality and inequality constraints.
- **Convex vs. Non-Convex:** Convexity guarantees every local minimum is global; non-convexity introduces suboptimal basins and saddle points.
- **Conditioning & Smoothness:** Large condition numbers $\kappa = \lambda_{\max}/\lambda_{\min}$ cause zig-zagging, while non-smooth penalties require subgradients or proximal steps.
- **Up Next:** [Convex Sets and Convex Functions](../01-convex-sets-and-convex-functions/README.md) formalises the exact tests that tell you when an ML problem has a unique, globally reachable solution.

---

Next: [Convex Sets and Convex Functions](../01-convex-sets-and-convex-functions/README.md) · Track overview: [Track: Optimisation for ML](../README.md)
