# Constrained Optimisation and Lagrange Multipliers

<!-- hero: hld -->
**Track 12: Optimisation for ML · Lesson 4 of 8** · Prerequisites: [Gradient Descent: Convergence and Step Sizes](../02-gradient-descent-convergence-and-step-sizes/README.md)

> [!sixty]
> 1. **Equality constraints restrict where you can move, so $\nabla f(x^*) = 0$ no longer holds.** At a constrained optimum, you only need zero *feasible* descent—meaning $\nabla f(x^*)$ is orthogonal to the constraint surface.
> 2. **The Lagrangian $\mathcal{L}(x, \nu) = f(x) + \sum_j \nu_j h_j(x)$ turns constrained problems into stationary equations.** Setting $\nabla_x \mathcal{L} = 0$ expresses $\nabla f(x^*)$ as a linear combination of constraint gradients $\nabla h_j(x^*)$.
> 3. **Lagrange multipliers $\nu_j$ measure sensitivity (shadow prices).** Specifically, $\nu_j^*$ tells you how much the optimal objective $f(x^*)$ changes per unit perturbation of constraint $j$.
> 4. **Constraint qualification (LICQ) is required for $\nabla_x \mathcal{L} = 0$ to be necessary.** If constraint gradients are linearly dependent at $x^*$, multipliers may not exist.
> 5. **Projection & Augmented Lagrangian methods bring constraints into iterative solvers.** Projected GD enforces hard constraints at every step, while Augmented Lagrangians (ADMM) scale to millions of variables.

## Roadmap

Real-world ML models rarely live in unconstrained $\mathbb{R}^d$: portfolio weights must sum to $1$, probability distributions live on the simplex, PCA directions must have unit norm, and fairness-constrained classifiers must match group false-positive rates.

After this lecture you will be able to:
- Explain geometrically why $\nabla f(x^*) + \sum_j \nu_j \nabla h_j(x^*) = 0$ holds at an equality-constrained optimum.
- Formulate the Lagrangian $\mathcal{L}(x, \nu)$ and solve equality-constrained quadratic and entropy problems analytically.
- Interpret Lagrange multipliers as shadow prices $\partial f^* / \partial b_j$ for constraint budgets.
- Compare penalty methods, projected gradient descent, and Augmented Lagrangians for enforcing constraints in production.

> [!key]
> At an equality-constrained optimum, the objective gradient cannot have any component tangent to the constraint manifold—it must lie entirely in the span of the constraint normals.

<!-- play: ml-opt-step-lab -->

---

## Why This Matters

In quantitative finance, ad-budget allocation, and fair ML, constraints are business-critical invariants rather than optional regularisers. Replacing a hard constraint $\sum_i w_i = 1$ with an ad-hoc penalty $\rho(\sum_i w_i - 1)^2$ and guessing $\rho = 10$ either violates the budget constraint at inference time or creates extreme ill-conditioning ($\kappa \propto \rho$) that stalls gradient descent. Lagrange multipliers and Augmented Lagrangians solve both problems cleanly: exact constraint satisfaction without numerical blow-up.

---

## 1. Architectural & Mathematical Foundations

### 1.1 Geometry of Equality Constraints

Consider minimising $f(x)$ subject to $p$ smooth equality constraints:
$$\min_{x \in \mathbb{R}^d} f(x) \quad \text{subject to} \quad h_j(x) = 0, \quad j = 1, \dots, p$$

Any feasible perturbation $x^* + \epsilon v$ must satisfy $h_j(x^* + \epsilon v) \approx h_j(x^*) + \epsilon \nabla h_j(x^*)^T v = 0$, so feasible directions $v$ lie in the **tangent space**:
$$\mathcal{T}(x^*) = \{ v \in \mathbb{R}^d : \nabla h_j(x^*)^T v = 0 \;\forall j = 1, \dots, p \}$$

For $x^*$ to be a local minimum, moving along any $v \in \mathcal{T}(x^*)$ cannot decrease $f$: $\nabla f(x^*)^T v = 0$ for all $v \in \mathcal{T}(x^*)$. By linear algebra, a vector orthogonal to the nullspace of $J_h(x^*)$ must lie in the row space of $J_h(x^*)$—meaning there exist **Lagrange multipliers** $\nu = (\nu_1, \dots, \nu_p)^T \in \mathbb{R}^p$ such that:
$$\nabla f(x^*) + \sum_{j=1}^p \nu_j^* \nabla h_j(x^*) = 0$$

```mermaid
flowchart TD
    Problem["min f(x) s.t. h_j(x) = 0"] --> Lag["Form Lagrangian:\nL(x, nu) = f(x) + sum nu_j h_j(x)"]
    Lag --> GradX["Stationarity: grad_x L(x, nu) = 0"]
    Lag --> GradNu["Primal Feasibility: grad_nu L = h(x) = 0"]
    GradX --> Solve["Solve system for (x*, nu*)"]
    GradNu --> Solve
    Solve --> Check{"Check 2nd-order\ncondition on tangent space?"}
    Check -->|"Positive definite on T(x*)"| Opt["Verified Local Minimum"]
```

> [!model]
> Imagine **rolling a marble inside a narrow curved pipe** ($h(x) = 0$) under gravity ($-\nabla f(x)$). The marble stops not where gravity vanishes, but where gravity pulls straight into the pipe wall—so the normal reaction force of the wall ($\sum \nu_j \nabla h_j$) cancels gravity completely, leaving zero force along the pipe.

### 1.2 The Lagrangian & Sensitivity (Shadow Prices)

Define the **Lagrangian**:
$$\mathcal{L}(x, \nu) = f(x) + \sum_{j=1}^p \nu_j h_j(x)$$
Its stationary points ($\nabla_x \mathcal{L} = 0$, $\nabla_\nu \mathcal{L} = 0$) recover both the normal-alignment condition and primal feasibility $h_j(x) = 0$.

If we perturb constraint $j$ to $h_j(x) = b_j$ and let $f^*(b)$ be the perturbed optimal value, the **Envelope Theorem** gives:
$$\frac{\partial f^*(b)}{\partial b_j}\bigg|_{b=0} = -\nu_j^*$$
Thus $|\nu_j^*|$ is the exact **shadow price** of constraint $j$: how much the optimal objective improves per unit relaxation of the constraint.

### 1.3 Hand-Worked Numeric Example: Minimum-Norm Point on a Hyperplane

Find the point $(x_1, x_2)$ closest to the origin on the line $2x_1 + x_2 = 5$:
$$\min_{x_1, x_2} \; f(x) = \frac{1}{2}(x_1^2 + x_2^2) \quad \text{s.t.} \quad h(x) = 2x_1 + x_2 - 5 = 0$$

1. **Form the Lagrangian:**
   $$\mathcal{L}(x_1, x_2, \nu) = \frac{1}{2}(x_1^2 + x_2^2) + \nu(2x_1 + x_2 - 5)$$
2. **Take gradients and set to zero:**
   - $\frac{\partial \mathcal{L}}{\partial x_1} = x_1 + 2\nu = 0 \implies x_1 = -2\nu$
   - $\frac{\partial \mathcal{L}}{\partial x_2} = x_2 + \nu = 0 \implies x_2 = -\nu$
   - $\frac{\partial \mathcal{L}}{\partial \nu} = 2x_1 + x_2 - 5 = 0$
3. **Substitute into the constraint:**
   $$2(-2\nu) + (-\nu) - 5 = 0 \implies -5\nu = 5 \implies \nu^* = -1$$
4. **Recover $x^*$ and $f^*$:**
   $$x_1^* = 2, \quad x_2^* = 1, \quad f^*(x^*) = \frac{1}{2}(2^2 + 1^2) = 2.5$$
   Check shadow price: if RHS increases from $5$ to $5.1$ ($\Delta b = +0.1$), new $f^* = \frac{5.1^2}{2 \cdot 5} = 2.601$, so $\Delta f^* / \Delta b \approx 1.0 = -\nu^*$.

> [!pitfall]
> **Assuming $\nabla_x \mathcal{L} = 0$ always holds without Constraint Qualification.** If $\nabla h_1(x^*), \dots, \nabla h_p(x^*)$ are linearly dependent (violating LICQ), e.g. $h_1(x) = x^2 = 0$, then $\nabla h_1(0) = 0$ and $\nabla f(0) + \nu \cdot 0 = 0$ fails whenever $\nabla f(0) \ne 0$.

### 1.4 Methods for Enforcing Equality Constraints

| Method | Mechanism | Constraint Satisfaction | Conditioning | Best Use Case |
|---|---|---|---|---|
| Analytical Lagrangian | Solve $\nabla_x \mathcal{L} = 0, h(x) = 0$ | Exact | N/A | Small closed-form ML subproblems (PCA, MaxEnt, Ridge) |
| Quadratic Penalty | $\min f(x) + \frac{\rho}{2}\|h(x)\|_2^2$ | Approximate ($O(1/\rho)$) | Poor ($\kappa \propto \rho$) | Quick prototypes only |
| Projected GD | $x_{t+1} = \Pi_{\mathcal{C}}(x_t - \eta \nabla f(x_t))$ | Exact at every step | Same as unconstrained | Simple sets (simplex, $\ell_2$ ball, affine subspace) |
| Augmented Lagrangian | $\mathcal{L}_\rho = \mathcal{L}(x, \nu) + \frac{\rho}{2}\|h(x)\|_2^2$ | Exact at convergence | Moderate ($\rho$ stays bounded) | Large-scale constrained ML & ADMM |

---

## 2. Production Implementation & Try It Live

### Try It Live (Browser Python)

Run this pure-Python solver comparing (1) exact analytical projection onto $2x_1 + x_2 = 5$ via Projected GD and (2) the Augmented Lagrangian Method (ALM) starting from $(0, 0)$:

```python
def f(x):
    # Objective: 0.5 * ((x1 - 4)^2 + (x2 + 1)^2)
    return 0.5 * ((x[0] - 4.0) ** 2 + (x[1] + 1.0) ** 2)

def grad_f(x):
    return [x[0] - 4.0, x[1] + 1.0]

def h(x):
    # Constraint: 2*x1 + x2 - 5 = 0
    return 2.0 * x[0] + x[1] - 5.0

def project_hyperplane(x):
    # Project x onto a^T z = b where a = [2, 1], b = 5
    gap = 2.0 * x[0] + x[1] - 5.0
    norm2 = 2.0**2 + 1.0**2
    return [x[0] - (gap / norm2) * 2.0, x[1] - (gap / norm2) * 1.0]

# 1. Projected Gradient Descent
x_pgd = [0.0, 5.0]
for _ in range(30):
    g = grad_f(x_pgd)
    x_pgd = project_hyperplane([x_pgd[0] - 0.5 * g[0], x_pgd[1] - 0.5 * g[1]])

print(f"Projected GD : x=({x_pgd[0]:.6f}, {x_pgd[1]:.6f}), h(x)={h(x_pgd):.2e}, f={f(x_pgd):.6f}")

# 2. Augmented Lagrangian Method: L_rho(x, nu) = f(x) + nu*h(x) + 0.5*rho*h(x)^2
x_alm = [0.0, 0.0]
nu = 0.0
rho = 2.0
for outer in range(12):
    # Inner GD on L_rho
    for _ in range(40):
        g = grad_f(x_alm)
        hv = h(x_alm)
        gx = [g[0] + (nu + rho * hv) * 2.0, g[1] + (nu + rho * hv) * 1.0]
        x_alm = [x_alm[0] - 0.05 * gx[0], x_alm[1] - 0.05 * gx[1]]
    nu += rho * h(x_alm)

print(f"Augmented Lag: x=({x_alm[0]:.6f}, {x_alm[1]:.6f}), h(x)={h(x_alm):.2e}, nu={nu:.6f}, f={f(x_alm):.6f}")
```

---

## 3. Common Pitfalls & Case Study

### Case Study: Budget-Constrained Ad Allocation with Penalty Blow-Up
A marketplace ML team needed to allocate daily ad spend $w \in \mathbb{R}^{500}$ to maximise predicted conversions $\sum_i r_i \log(1 + w_i)$ subject to $\sum_i w_i = B$. They initially added a quadratic penalty $\frac{\rho}{2}(\sum_i w_i - B)^2$ with $\rho = 10^6$ to enforce the budget within $0.01\%$.

- **Root Cause:** The Hessian of the penalty term $\rho \mathbf{1}\mathbf{1}^T$ has rank-1 eigenvalue $500 \rho = 5 \times 10^8$ along $\mathbf{1}$, while orthogonal directions had curvature $\sim 1$. The resulting condition number $\kappa \approx 5 \times 10^8$ froze gradient descent.
- **Fix:** Switching to an **Augmented Lagrangian** update ($\nu \leftarrow \nu + \rho(\sum_i w_i - B)$) with moderate $\rho = 10$ achieved exact budget satisfaction ($|\sum_i w_i - B| < 10^{-8}$) in 25 outer iterations without ill-conditioning.

### Common Pitfalls
1. **Unconstrained second-order test on constrained optima:** At a constrained minimum, $\nabla^2_{xx} \mathcal{L}(x^*, \nu^*)$ only needs to be positive definite on the **tangent space** $\mathcal{T}(x^*)$, not on all of $\mathbb{R}^d$.
2. **Sign confusion on $\nu$:** For equality constraints $h(x) = 0$, $\nu$ is unrestricted in sign ($\nu \in \mathbb{R}^p$); flipping the sign of $\mathcal{L}$ flips $\nu^*$, so always state your sign convention explicitly.
3. **Forgetting projection cost:** Projected GD is fast only when $\Pi_{\mathcal{C}}$ is cheap (simplex, box, $\ell_2$ ball); for complex linear constraints $Ax = b$, Augmented Lagrangian or dual methods are usually faster.

---

> [!cheatsheet] Constrained Optimisation & Lagrange Multipliers — Master Cheat Sheet
> ### 1. Equality-Constrained Optimality
> - **Lagrangian:** $\mathcal{L}(x, \nu) = f(x) + \sum_{j=1}^p \nu_j h_j(x)$ with $\nu_j \in \mathbb{R}$.
> - **First-Order Necessary (under LICQ):** $\nabla_x \mathcal{L}(x^*, \nu^*) = 0$ and $h_j(x^*) = 0$.
> - **Shadow Price:** $\partial f^*(b)/\partial b_j = -\nu_j^*$.
>
> ### 2. Algorithmic Choices
> - **Projected GD:** $x_{t+1} = \Pi_{\mathcal{C}}(x_t - \eta \nabla f(x_t))$ when $\Pi_{\mathcal{C}}$ is closed-form.
> - **Augmented Lagrangian:** Minimise $f(x) + \nu^T h(x) + \frac{\rho}{2}\|h(x)\|_2^2$, then update $\nu \leftarrow \nu + \rho h(x)$.
>
> ### 3. Verification Checklist
> - [ ] Verify constraint gradients $\{\nabla h_j(x^*)\}$ are linearly independent (LICQ)
> - [ ] Solve $\nabla_x \mathcal{L} = 0$ together with $h(x) = 0$
> - [ ] Use Augmented Lagrangian instead of huge quadratic penalties to avoid $\kappa \propto \rho$

---

## Interview questions

> [!interview]
> **Why does $\nabla f(x^*) + \sum_j \nu_j \nabla h_j(x^*) = 0$ hold at an equality-constrained minimum?**  
> Any infinitesimal feasible move $v$ must keep $h_j(x^* + \epsilon v) = 0$, meaning $\nabla h_j(x^*)^T v = 0$ for all $j$ ($v$ lies in the tangent space). At a minimum, no feasible direction can decrease $f$, so $\nabla f(x^*)^T v = 0$ for all such $v$. Thus $\nabla f(x^*)$ is orthogonal to the nullspace of the constraint Jacobian, which by the fundamental theorem of linear algebra means $\nabla f(x^*)$ is a linear combination of the constraint gradients $\nabla h_j(x^*)$.

> [!interview]
> **What is the difference between a quadratic penalty method and an Augmented Lagrangian method?**  
> A quadratic penalty method minimises $f(x) + \frac{\rho}{2}\|h(x)\|_2^2$ and can only achieve exact feasibility $h(x) \to 0$ as $\rho \to \infty$, which destroys Hessian conditioning ($\kappa \propto \rho$). An Augmented Lagrangian keeps $\rho$ moderate and adds a linear multiplier term $\nu^T h(x)$ updated via $\nu \leftarrow \nu + \rho h(x)$, achieving exact constraint satisfaction without sending $\rho \to \infty$.

> [!interview]
> **In PCA, we maximise $w^T \Sigma w$ subject to $\|w\|_2^2 = 1$. What does the Lagrange multiplier $\nu$ represent?**  
> Forming $\mathcal{L}(w, \nu) = w^T \Sigma w - \nu(w^T w - 1)$ and setting $\nabla_w \mathcal{L} = 0$ yields $\Sigma w = \nu w$. Thus $w^*$ is an eigenvector of the covariance matrix $\Sigma$, and the Lagrange multiplier $\nu^*$ is its **eigenvalue** (the variance explained along $w^*$).

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Constrained Optimisation & Lagrange Multipliers Quiz](/practice/quiz/ml-opt-constrained-lagrange/).

<details>
<summary><strong>1. Why is $\nabla f(x^*) = 0$ generally false at a constrained optimum?</strong></summary>

Because the unconstrained descent direction $-\nabla f(x^*)$ can point into the infeasible region; at a constrained optimum, $\nabla f(x^*)$ is balanced by a linear combination of constraint normals $\nabla h_j(x^*)$.
</details>

<details>
<summary><strong>2. What sign restriction applies to Lagrange multipliers $\nu_j$ for equality constraints $h_j(x) = 0$?</strong></summary>

None—equality multipliers $\nu_j \in \mathbb{R}$ are unrestricted in sign.
</details>

<details>
<summary><strong>3. What does $\nu_j^*$ measure in terms of the optimal objective $f^*$?</strong></summary>

The shadow price (sensitivity): $-\nu_j^* = \partial f^*(b) / \partial b_j$ for $h_j(x) = b_j$.
</details>

<details>
<summary><strong>4. Why does a pure quadratic penalty $\frac{\rho}{2}\|h(x)\|_2^2$ fail in practice when high accuracy is required?</strong></summary>

Exact feasibility requires $\rho \to \infty$, which drives the Hessian condition number $\kappa \to \infty$ and stalls first-order solvers.
</details>

<details>
<summary><strong>5. True or False: Under LICQ, the constraint gradients $\nabla h_j(x^*)$ must be linearly independent at $x^*$ for the Lagrange multiplier rule to be guaranteed necessary.</strong></summary>

**True.** Without constraint qualification, multipliers may fail to exist even at a valid minimum.
</details>

<details>
<summary><strong>6. In the Augmented Lagrangian update $\nu \leftarrow \nu + \rho h(x)$, what happens when $h(x) = 0$?</strong></summary>

The multiplier stops changing ($\nu$ has converged to $\nu^*$), and the penalty term vanishes while the gradient condition reduces to $\nabla_x \mathcal{L}(x^*, \nu^*) = 0$.
</details>

## Summary

- **Equality Constraints:** At $x^*$, $\nabla f(x^*)$ lies in the span of constraint normals: $\nabla_x \mathcal{L}(x^*, \nu^*) = 0$.
- **Shadow Prices:** Multipliers $\nu^*$ quantify the marginal cost of tightening each constraint.
- **Practical Solvers:** Projected GD handles simple convex sets; Augmented Lagrangians achieve exact feasibility without $\rho \to \infty$ ill-conditioning.
- **Up Next:** [Duality and the KKT Conditions](../04-duality-and-the-kkt-conditions/README.md) extends Lagrangians to inequality constraints, dual problems, and SVMs.

---

Previous: [Gradient Descent: Convergence and Step Sizes](../02-gradient-descent-convergence-and-step-sizes/README.md) · Next: [Duality and the KKT Conditions](../04-duality-and-the-kkt-conditions/README.md) · Track overview: [Track: Optimisation for ML](../README.md)
