# Duality and the KKT Conditions

<!-- hero: hld -->
**Track 12: Optimisation for ML · Lesson 5 of 8** · Prerequisites: [Constrained Optimisation and Lagrange Multipliers](../03-constrained-optimisation-and-lagrange-multipliers/README.md)

> [!sixty]
> 1. **Inequality constraints $g_i(x) \le 0$ require non-negative dual multipliers $\lambda_i \ge 0$.** You can only push back against a one-way fence from the outside, so the multiplier sign is constrained.
> 2. **The Lagrange dual function $q(\lambda, \nu) = \inf_x \mathcal{L}(x, \lambda, \nu)$ is always concave.** Even if the primal is non-convex, maximising the dual is a convex problem that always gives a lower bound $d^* \le p^*$ (weak duality).
> 3. **Slater's condition bridges the duality gap ($d^* = p^*$).** For a convex primal with a strictly feasible interior point ($g_i(\tilde{x}) < 0$), strong duality holds and the duality gap is zero.
> 4. **The 4 KKT conditions are necessary and (for convex problems) sufficient for optimality.** Stationarity, primal feasibility, dual feasibility ($\lambda_i \ge 0$), and complementary slackness ($\lambda_i g_i(x^*) = 0$) completely characterise $x^*$.
> 5. **Complementary slackness explains why SVMs are sparse.** Training points strictly inside the margin have $g_i < 0 \implies \alpha_i = 0$; only support vectors on the margin boundary have $\alpha_i > 0$.

## Roadmap

Inequality constraints—margins, box bounds, KL-divergence trust regions, and risk caps—are everywhere in ML. Duality transforms hard primal constraints over $d$ features into dual variables over $N$ samples, unlocking the kernel trick in Support Vector Machines and giving any iterative solver an exact stopping certificate: the duality gap.

After this lecture you will be able to:
- Formulate the Lagrangian and Lagrange dual problem for programmes with both inequality and equality constraints.
- Distinguish weak duality ($d^* \le p^*$) from strong duality ($d^* = p^*$) and verify Slater's condition.
- Apply the 4 Karush-Kuhn-Tucker (KKT) conditions to solve inequality-constrained problems analytically.
- Derive the dual SVM problem and explain why complementary slackness produces sparse support vectors.

> [!key]
> Complementary slackness ($\lambda_i^* g_i(x^*) = 0$) acts as an on/off switch: either a constraint is active at the boundary ($g_i = 0$) and exerts force ($\lambda_i \ge 0$), or it is inactive ($g_i < 0$) and its multiplier is strictly zero.

<!-- play: ml-opt-step-lab -->

---

## Why This Matters

In production solvers—from linear/quadratic programming in ad-auction pacing to dual coordinate descent in `LIBLINEAR` and `scikit-learn`'s `SVC`—stopping criteria based on $\|\nabla f(x_t)\|_2 < \epsilon$ fail when constraints are active because the gradient is non-zero at the boundary. By tracking the **duality gap** $f(x_t) - q(\lambda_t, \nu_t) \ge f(x_t) - p^*$, production solvers obtain an exact mathematical certificate of suboptimality: when the gap is $< 10^{-4}$, you know with certainty that $f(x_t)$ is within $10^{-4}$ of the true global optimum.

---

## 1. Architectural & Mathematical Foundations

### 1.1 Primal, Lagrangian, and Dual Problem

Consider the general primal problem:
$$\begin{aligned}
p^* = \min_{x \in \mathbb{R}^d} \quad & f(x) \\
\text{s.t.} \quad & g_i(x) \le 0, \quad i = 1, \dots, m \\
& h_j(x) = 0, \quad j = 1, \dots, p
\end{aligned}$$

The **Lagrangian** is $\mathcal{L}(x, \lambda, \nu) = f(x) + \sum_{i=1}^m \lambda_i g_i(x) + \sum_{j=1}^p \nu_j h_j(x)$ with $\lambda \ge 0$. The **Lagrange dual function** is:
$$q(\lambda, \nu) = \inf_{x \in \mathcal{D}} \mathcal{L}(x, \lambda, \nu)$$
Because $q(\lambda, \nu)$ is the pointwise infimum of a family of affine functions in $(\lambda, \nu)$, **$q(\lambda, \nu)$ is always concave**, regardless of whether $f$ is convex.

Maximising $q(\lambda, \nu)$ subject to $\lambda \ge 0$ gives the **dual optimum** $d^*$.
- **Weak Duality:** Always holds: $d^* \le p^*$ (for every feasible $x$ and $\lambda \ge 0$, $\mathcal{L}(x, \lambda, \nu) \le f(x)$).
- **Strong Duality ($d^* = p^*$):** Holds for convex problems when **Slater's condition** is satisfied—there exists a strictly feasible point $\tilde{x} \in \text{relint}(\mathcal{D})$ with $g_i(\tilde{x}) < 0$ for all non-affine $g_i$ and $h_j(\tilde{x}) = 0$.

```mermaid
flowchart TD
    Primal["Primal: p* = min f(x)\ns.t. g_i(x) <= 0, h_j(x) = 0"] --> Lag["Lagrangian L(x, lam, nu)\nwith lam >= 0"]
    Lag --> Dual["Dual: d* = max q(lam, nu)\n(Always concave!)"]
    Dual --> Weak["Weak Duality: d* <= p*"]
    Weak --> Slater{"Convex + Slater's\nCondition?"}
    Slater -->|"Yes"| Strong["Strong Duality: d* = p*\n(Zero duality gap)"]
    Strong --> KKT["KKT Conditions Necessary\n& Sufficient for (x*, lam*, nu*)"]
```

> [!model]
> Think of weak duality as a **floor and ceiling**: every feasible primal point $x$ gives an upper bound $f(x) \ge p^*$, and every dual point $\lambda \ge 0$ gives a lower bound $q(\lambda) \le d^*$. Under strong duality, the floor and ceiling meet at $d^* = p^*$.

### 1.2 The Four KKT Conditions

When strong duality holds (and $f, g_i, h_j$ are differentiable), $(x^*, \lambda^*, \nu^*)$ is primal-dual optimal **if and only if**:
1. **Stationarity:** $\nabla f(x^*) + \sum_{i=1}^m \lambda_i^* \nabla g_i(x^*) + \sum_{j=1}^p \nu_j^* \nabla h_j(x^*) = 0$
2. **Primal Feasibility:** $g_i(x^*) \le 0$ for all $i$, and $h_j(x^*) = 0$ for all $j$
3. **Dual Feasibility:** $\lambda_i^* \ge 0$ for all $i$
4. **Complementary Slackness:** $\lambda_i^* g_i(x^*) = 0$ for all $i$

### 1.3 Hand-Worked Numeric Example: 1D Inequality & Complementary Slackness

Solve:
$$\min_{x \in \mathbb{R}} \; f(x) = \frac{1}{2}(x - 3)^2 \quad \text{s.t.} \quad g(x) = x - 2 \le 0$$

1. **Lagrangian:** $\mathcal{L}(x, \lambda) = \frac{1}{2}(x - 3)^2 + \lambda(x - 2)$ with $\lambda \ge 0$.
2. **Stationarity:** $\frac{\partial \mathcal{L}}{\partial x} = (x - 3) + \lambda = 0 \implies x = 3 - \lambda$.
3. **Case A ($\lambda = 0$, inactive constraint):** $x = 3$, which violates $g(3) = 3 - 2 = 1 \le 0$. Infeasible!
4. **Case B ($g(x) = 0$, active constraint):** $x^* = 2 \implies \lambda^* = 3 - 2 = 1 \ge 0$.
   - Primal feasible? $g(2) = 0 \le 0$ (Yes).
   - Dual feasible? $\lambda^* = 1 \ge 0$ (Yes).
   - Complementary slackness? $\lambda^* g(x^*) = 1 \cdot 0 = 0$ (Yes).
   - Dual objective: $q(\lambda) = \frac{1}{2}(-\lambda)^2 + \lambda(1 - \lambda) = -\frac{1}{2}\lambda^2 + \lambda$, maximised at $\lambda^* = 1$ with $d^* = 0.5 = f(2) = p^*$.

### 1.4 Link to Support Vector Machines (SVMs)

For hard-margin SVM, we solve $\min_{w, b} \frac{1}{2}\|w\|_2^2$ subject to $g_i(w, b) = 1 - y_i(w^T x_i + b) \le 0$. Forming the Lagrangian with multipliers $\alpha_i \ge 0$ and setting $\nabla_w \mathcal{L} = 0, \frac{\partial \mathcal{L}}{\partial b} = 0$ gives:
$$w^* = \sum_{i=1}^N \alpha_i^* y_i x_i, \qquad \sum_{i=1}^N \alpha_i^* y_i = 0$$
Substituting back yields the **SVM dual**:
$$\max_{\alpha \ge 0} \sum_{i=1}^N \alpha_i - \frac{1}{2} \sum_{i,j=1}^N \alpha_i \alpha_j y_i y_j (x_i^T x_j) \quad \text{s.t.} \quad \sum_{i=1}^N \alpha_i y_i = 0$$
Notice two consequences: (1) features only appear as inner products $x_i^T x_j$, enabling the **kernel trick** $K(x_i, x_j)$, and (2) by complementary slackness $\alpha_i^*(1 - y_i(w^{*T} x_i + b^*)) = 0$, only points on the margin ($y_i(w^{*T} x_i + b^*) = 1$) can have $\alpha_i^* > 0$ (the **support vectors**).

> [!pitfall]
> **Forgetting dual feasibility $\lambda_i \ge 0$ when solving KKT cases.** If an inequality constraint $g_i(x) \le 0$ is satisfied strictly by the unconstrained minimum, forcing $g_i(x) = 0$ yields a negative multiplier $\lambda_i < 0$, which violates dual feasibility.

---

## 2. Production Implementation & Try It Live

### Try It Live (Browser Python)

Run this pure-Python projected dual coordinate ascent solver for a small soft-margin SVM dual ($C = 1.0$) and verify KKT complementary slackness and the duality gap:

```python
# 4 separable 2D points: y in {+1, -1}
X = [[2.0, 2.0], [3.0, 1.0], [0.0, 0.0], [1.0, 0.0]]
y = [1.0, 1.0, -1.0, -1.0]
C = 2.0
N = len(X)

# Precompute Gram matrix K_ij = y_i * y_j * (x_i . x_j)
def dot(a, b):
    return a[0] * b[0] + a[1] * b[1]

# Simplified dual ascent on L2-regularised hinge (no bias b for clarity):
# max_{0 <= alpha <= C} sum(alpha_i) - 0.5 * alpha^T Q alpha, Q_ij = y_i y_j (x_i . x_j)
alpha = [0.0] * N
Q = [[y[i] * y[j] * dot(X[i], X[j]) for j in range(N)] for i in range(N)]

for _ in range(100):
    for i in range(N):
        grad_i = 1.0 - sum(Q[i][j] * alpha[j] for j in range(N))
        alpha_new = alpha[i] + grad_i / max(Q[i][i], 1e-12)
        alpha[i] = min(C, max(0.0, alpha_new))

w = [sum(alpha[i] * y[i] * X[i][d] for i in range(N)) for d in range(2)]
primal = 0.5 * dot(w, w) + C * sum(max(0.0, 1.0 - y[i] * dot(w, X[i])) for i in range(N))
dual = sum(alpha) - 0.5 * sum(alpha[i] * alpha[j] * Q[i][j] for i in range(N) for j in range(N))

print(f"w = ({w[0]:.4f}, {w[1]:.4f})")
print(f"alpha = {[round(a, 4) for a in alpha]}")
print(f"Primal = {primal:.6f}, Dual = {dual:.6f}, Duality Gap = {primal - dual:.2e}")
for i in range(N):
    margin = y[i] * dot(w, X[i])
    print(f"  Sample {i}: margin={margin:.4f}, alpha={alpha[i]:.4f}")
```

---

## 3. Common Pitfalls & Case Study

### Case Study: Dual Coordinate Descent Convergence in Large-Scale Text Classification
An NLP team trained linear SVMs on 2M sparse TF-IDF documents ($d = 500{,}000$) using primal subgradient descent with a fixed 1,000-epoch budget. Inference accuracy fluctuated wildly across runs because the subgradient oscillated near hinge kinks.

- **Root Cause:** Primal hinge loss is non-smooth, so subgradient descent converges at $O(1/\sqrt{T})$ and provides no tight suboptimality bound.
- **Fix:** Switching to Dual Coordinate Descent (solving the smooth quadratic dual with box constraints $0 \le \alpha_i \le C$) and stopping when the **duality gap** fell below $10^{-3}$ achieved exact convergence in under 30 passes over the data.

### Common Pitfalls
1. **Confusing KKT necessity vs. sufficiency:** KKT conditions are *sufficient* for global optimality on **convex** problems, but only *necessary* (under constraint qualification) on non-convex problems—a KKT point of a non-convex problem can be a local min or saddle.
2. **Ignoring Slater's condition:** On rare pathological convex problems without a strictly feasible point, strong duality can fail ($d^* < p^*$) or dual optima may not be attained.
3. **Dropping $0 \le \alpha_i \le C$ in soft-margin SVMs:** Hard-margin SVMs only require $\alpha_i \ge 0$; adding slack variables $\xi_i \ge 0$ with penalty $C\sum \xi_i$ caps the dual variables at $\alpha_i \le C$ (points with $\alpha_i = C$ are margin violators).

---

> [!cheatsheet] Duality & KKT Conditions — Master Cheat Sheet
> ### 1. KKT Conditions for $\min f(x)$ s.t. $g_i(x) \le 0, h_j(x) = 0$
> - **Stationarity:** $\nabla f(x^*) + \sum_i \lambda_i^* \nabla g_i(x^*) + \sum_j \nu_j^* \nabla h_j(x^*) = 0$.
> - **Primal Feasibility:** $g_i(x^*) \le 0$, $h_j(x^*) = 0$.
> - **Dual Feasibility:** $\lambda_i^* \ge 0$.
> - **Complementary Slackness:** $\lambda_i^* g_i(x^*) = 0$.
>
> ### 2. Duality Properties
> - **Dual Function:** $q(\lambda, \nu) = \inf_x \mathcal{L}(x, \lambda, \nu)$ is **always concave**.
> - **Weak Duality:** $d^* \le p^*$ always.
> - **Strong Duality:** $d^* = p^*$ when primal is convex and Slater's condition holds.
>
> ### 3. SVM Dual Summary
> - [ ] $w^* = \sum_i \alpha_i^* y_i x_i$ with $0 \le \alpha_i^* \le C$ (soft-margin)
> - [ ] Support vectors satisfy $y_i(w^{*T} x_i + b^*) \le 1$ and $\alpha_i^* > 0$
> - [ ] Use duality gap $p(x_t) - q(\lambda_t, \nu_t)$ as exact stopping criterion

---

## Interview questions

> [!interview]
> **State the four KKT conditions and explain complementary slackness intuitively.**  
> The four KKT conditions are: (1) Stationarity ($\nabla_x \mathcal{L} = 0$), (2) Primal feasibility ($g_i \le 0, h_j = 0$), (3) Dual feasibility ($\lambda_i \ge 0$), and (4) Complementary slackness ($\lambda_i g_i(x^*) = 0$). Complementary slackness means an inequality constraint can only exert a non-zero force ($\lambda_i > 0$) if the solution sits right on its boundary ($g_i(x^*) = 0$); if $g_i(x^*) < 0$ (strictly inside the fence), the constraint is inactive and $\lambda_i$ must be $0$.

> [!interview]
> **Why is the Lagrange dual function $q(\lambda, \nu) = \inf_x \mathcal{L}(x, \lambda, \nu)$ always concave, even when the primal objective $f(x)$ is non-convex?**  
> For any fixed $x$, $\mathcal{L}(x, \lambda, \nu) = f(x) + \lambda^T g(x) + \nu^T h(x)$ is an affine (linear + constant) function of $(\lambda, \nu)$. An affine function is concave, and the pointwise infimum of any family of concave functions is always concave.

> [!interview]
> **In a soft-margin SVM, what do the dual variables $\alpha_i = 0$, $0 < \alpha_i < C$, and $\alpha_i = C$ tell you about training sample $i$?**  
> By KKT complementary slackness, $\alpha_i = 0$ means sample $i$ is strictly outside the margin ($y_i(w^T x_i + b) \ge 1$) and does not affect $w$. $0 < \alpha_i < C$ means sample $i$ lies *exactly* on the margin boundary ($y_i(w^T x_i + b) = 1$, a free support vector). $\alpha_i = C$ means sample $i$ violates the margin ($y_i(w^T x_i + b) \le 1$, with slack $\xi_i \ge 0$).

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Duality & KKT Conditions Quiz](/practice/quiz/ml-opt-duality-and-kkt/).

<details>
<summary><strong>1. Why must inequality Lagrange multipliers satisfy $\lambda_i \ge 0$?</strong></summary>

Because $g_i(x) \le 0$ is a one-sided constraint: to lower-bound $f(x)$ via $\mathcal{L}(x, \lambda) = f(x) + \sum \lambda_i g_i(x) \le f(x)$ for all feasible $x$, we need $\lambda_i \ge 0$.
</details>

<details>
<summary><strong>2. True or False: If the primal problem is non-convex, its Lagrange dual problem is also non-convex.</strong></summary>

**False.** The dual function $q(\lambda, \nu)$ is always concave (so maximising $q$ is always a convex problem), though weak duality ($d^* < p^*$) may have a non-zero duality gap.
</details>

<details>
<summary><strong>3. What does Slater's condition require for a convex problem?</strong></summary>

There exists a strictly feasible point $\tilde{x}$ in the relative interior of the domain such that $g_i(\tilde{x}) < 0$ for all non-affine inequality constraints (and $h_j(\tilde{x}) = 0$).
</details>

<details>
<summary><strong>4. In $\min \frac{1}{2}(x - 3)^2$ s.t. $x \le 2$, what are $x^*$ and $\lambda^*$?</strong></summary>

$x^* = 2$ and $\lambda^* = 1$.
</details>

<details>
<summary><strong>5. Why does the SVM dual allow the kernel trick?</strong></summary>

Because substituting $w^* = \sum_i \alpha_i y_i x_i$ into the dual objective expresses the entire problem strictly in terms of pairwise inner products $x_i^T x_j$, which can be replaced by $K(x_i, x_j)$.
</details>

<details>
<summary><strong>6. What is the duality gap at $(x, \lambda, \nu)$ and why is it useful in solvers?</strong></summary>

The duality gap is $f(x) - q(\lambda, \nu) \ge f(x) - p^*$; it gives a rigorous, computable upper bound on how far the current iterate is from the true global minimum.
</details>

## Summary

- **Inequality Constraints & Duals:** $\lambda_i \ge 0$ produces a concave dual problem $q(\lambda, \nu) \le p^*$.
- **Strong Duality:** Convexity + Slater's condition closes the duality gap ($d^* = p^*$).
- **KKT Conditions:** Stationarity, primal/dual feasibility, and complementary slackness ($\lambda_i g_i(x^*) = 0$) govern constrained optima and SVM sparsity.
- **Up Next:** [Second-Order Methods: Newton and Quasi-Newton](../05-second-order-methods-newton-and-quasi-newton/README.md) shows how Hessian curvature turns ill-conditioned valleys into unit spheres.

---

Previous: [Constrained Optimisation and Lagrange Multipliers](../03-constrained-optimisation-and-lagrange-multipliers/README.md) · Next: [Second-Order Methods: Newton and Quasi-Newton](../05-second-order-methods-newton-and-quasi-newton/README.md) · Track overview: [Track: Optimisation for ML](../README.md)
