# Second-Order Methods: Newton and Quasi-Newton

<!-- hero: hld -->
**Track 12: Optimisation for ML · Lesson 6 of 8** · Prerequisites: [Duality and the KKT Conditions](../04-duality-and-the-kkt-conditions/README.md)

> [!sixty]
> 1. **Newton's method preconditions the gradient by the inverse Hessian: $x_{t+1} = x_t - H_t^{-1} g_t$.** By fitting a local quadratic model, it rescales every direction by its curvature and eliminates ill-conditioning ($\kappa$ disappears).
> 2. **Newton achieves quadratic convergence locally.** Once close to $x^*$, $\|x_{t+1} - x^*\| \le C \|x_t - x^*\|^2$—doubling the number of accurate decimal digits at every single step.
> 3. **Exact Newton is $O(d^3)$ per step, which breaks when $d \ge 10{,}000$.** Forming and inverting a $d \times d$ Hessian is fast for tabular GLMs ($d \le 500$) but impossible for deep networks ($d \sim 10^8$).
> 4. **Quasi-Newton methods (BFGS and L-BFGS) approximate $H_t^{-1}$ from gradient history in $O(md)$ time.** L-BFGS stores only the last $m \approx 10$ step/gradient pairs $(s_k, y_k)$ and uses a two-loop recursion.
> 5. **Gauss-Newton and Natural Gradient approximate the Hessian without third-order instability.** Using $J^T J$ or the Fisher information matrix keeps curvature PSD on non-convex losses.

## Roadmap

First-order gradient descent treats every direction identically—taking tiny steps along flat valleys because a steep wall elsewhere forces $\eta < 2/L$. Second-order methods use curvature (the Hessian $H = \nabla^2 f$) to warp the coordinate system into a symmetric bowl, jumping straight to the minimum in a handful of iterations.

After this lecture you will be able to:
- Derive the Newton step from a second-order Taylor expansion and explain its affine invariance.
- Contrast linear convergence (GD), superlinear convergence (BFGS), and quadratic convergence (Newton).
- Implement L-BFGS's two-loop recursion in $O(md)$ memory and compute time without ever forming a $d \times d$ matrix.
- Choose between exact Newton, L-BFGS, Gauss-Newton, and first-order SGD/Adam based on parameter dimension $d$.

> [!key]
> Newton's method is affine-invariant: rescaling features by $10^6$ changes $g$ and $H$ in ways that cancel exactly in $H^{-1} g$, so Newton takes the exact same path regardless of feature units.

<!-- play: ml-opt-step-lab -->

---

## Why This Matters

In production tabular ML—scikit-learn's `LogisticRegression(solver='lbfgs')`, `statsmodels` GLMs, and SciPy scientific calibrators—L-BFGS and Newton-CG are the default solvers, converging to $10^{-8}$ precision in 15–40 iterations where vanilla GD needs 50,000. Conversely, teams that blindly run `torch.optim.LBFGS` on a 50M-parameter transformer blow through GPU memory or stall on mini-batch noise because quasi-Newton secant pairs $(s_k, y_k)$ break when gradients are stochastic. Knowing the exact $O(d^3)$ vs. $O(md)$ vs. $O(d)$ boundary keeps your solver fast and stable.

---

## 1. Architectural & Mathematical Foundations

### 1.1 The Newton Step and Affine Invariance

Around the current iterate $x_t$, approximate $f$ by its second-order Taylor expansion:
$$\hat{f}(x_t + \Delta x) = f(x_t) + g_t^T \Delta x + \frac{1}{2} \Delta x^T H_t \Delta x$$
where $g_t = \nabla f(x_t)$ and $H_t = \nabla^2 f(x_t) \succ 0$. Setting $\nabla_{\Delta x} \hat{f} = 0$ gives the **Newton step**:
$$\Delta x_{\text{nt}} = -H_t^{-1} g_t, \qquad x_{t+1} = x_t - \eta_t H_t^{-1} g_t$$

When $f$ is a positive-definite quadratic, Newton converges in **1 step** ($\eta = 1$). Near any smooth non-quadratic minimum where $H(x^*) \succ 0$ and $\nabla^2 f$ is Lipschitz, damped Newton switches to $\eta = 1$ and achieves **quadratic convergence**:
$$\|x_{t+1} - x^*\|_2 \le C \|x_t - x^*\|_2^2$$
If error is $10^{-2}$, the next step is $\sim 10^{-4}$, then $10^{-8}$, then $10^{-16}$.

```mermaid
flowchart TD
    Grad["Compute g_t = grad f(x_t)"] --> Dim{"Parameter count d?"}
    Dim -->|"Small (d <= 500)"| Exact["Exact Newton:\nSolve H_t p = -g_t in O(d^3)"]
    Dim -->|"Medium (500 < d <= 10^5)"| LBFGS["L-BFGS Two-Loop:\nApprox H_t^-1 g_t in O(m*d)"]
    Dim -->|"Large (d > 10^5, stochastic)"| First["First-Order / Adam:\nO(d) per mini-batch"]
    Exact --> Line["Backtracking Line Search\n(eta <= 1)"]
    LBFGS --> Line
    Line --> Update["x_(t+1) = x_t + eta * p"]
```

> [!model]
> Think of gradient descent as **walking down a steep canyon wearing blinders** (you only feel the local slope), whereas Newton's method **looks at the curvature of the canyon walls** and stretches the narrow axis until the canyon becomes a round bowl, stepping straight to the bottom.

### 1.2 Why Exact Newton is Expensive & Quasi-Newton (BFGS / L-BFGS)

Computing and factorising $H_t \in \mathbb{R}^{d \times d}$ costs $O(d^2)$ memory and $O(d^3)$ time per iteration. **Quasi-Newton** methods maintain an inverse-Hessian approximation $B_t^{-1} \approx H_t^{-1}$ using only gradient differences:
$$s_t = x_{t+1} - x_t, \qquad y_t = g_{t+1} - g_t$$
By the **secant condition**, we want $B_{t+1} s_t = y_t$ (or $B_{t+1}^{-1} y_t = s_t$). The **BFGS** update makes the minimal rank-2 symmetric PSD update satisfying the secant equation (provided the curvature condition $s_t^T y_t > 0$ holds):
$$H_{t+1}^{\text{inv}} = (I - \rho_t s_t y_t^T) H_t^{\text{inv}} (I - \rho_t y_t s_t^T) + \rho_t s_t s_t^T, \qquad \rho_t = \frac{1}{y_t^T s_t}$$

**L-BFGS (Limited-memory BFGS)** never stores the $d \times d$ matrix $H_t^{\text{inv}}$. Instead, it keeps only the last $m$ pairs $\{(s_k, y_k)\}_{k=t-m}^{t-1}$ (typically $m = 5\text{–}20$) and computes $p_t = -H_t^{\text{inv}} g_t$ in **$O(md)$** time via the **two-loop recursion**.

### 1.3 Hand-Worked Numeric Example: 1D Newton vs. GD on Logistic-Style Loss

Minimise $f(x) = e^x + e^{-2x}$ starting at $x_0 = 1.0$.
- $f'(x) = e^x - 2e^{-2x}$, $f''(x) = e^x + 4e^{-2x}$.
- At $x_0 = 1.0$:
  - $f'(1.0) = e^1 - 2e^{-2} \approx 2.7183 - 0.2707 = 2.4476$
  - $f''(1.0) = e^1 + 4e^{-2} \approx 2.7183 + 0.5413 = 3.2596$
- **Newton step ($\eta = 1$):**
  $$x_1 = 1.0 - \frac{2.4476}{3.2596} = 1.0 - 0.7509 = 0.2491$$
  Exact minimum is $x^* = \frac{\ln 2}{3} \approx 0.2310$. In **1 step**, error dropped from $0.769$ to $0.018$ ($42\times$ reduction); one more step reaches $0.2311$ (error $10^{-4}$).

### 1.4 Comparison of Second-Order and Quasi-Newton Methods

| Method | Memory | Per-Step Cost | Convergence Rate | Handles Non-PSD $H$? |
|---|---|---|---|---|
| Gradient Descent | $O(d)$ | $O(d)$ | Linear ($O(\kappa \log 1/\epsilon)$) | Yes |
| Exact Newton | $O(d^2)$ | $O(d^3)$ | Quadratic locally | Needs damping / shift $H + \lambda I$ |
| BFGS | $O(d^2)$ | $O(d^2)$ | Superlinear | Yes if $s_t^T y_t > 0$ |
| L-BFGS ($m$ pairs) | $O(md)$ | $O(md)$ | Superlinear | Yes if $s_t^T y_t > 0$ |
| Gauss-Newton | $O(d^2)$ or JVP | $O(Nd^2)$ | Linear–Quadratic | Always PSD ($J^T J \succeq 0$) |

> [!pitfall]
> **Running L-BFGS on noisy mini-batch gradients.** Mini-batch noise corrupts $y_t = g_{t+1} - g_t$, frequently violating $s_t^T y_t > 0$ and destabilising the inverse Hessian approximation. Always use full-batch (or deterministic) objectives with L-BFGS.

---

## 2. Production Implementation & Try It Live

### Try It Live (Browser Python)

Run this pure-Python implementation of **L-BFGS (with two-loop recursion + Armijo backtracking)** vs. **Gradient Descent** on an ill-conditioned 5D Rosenbrock-quadratic test function:

```python
def dot(a, b):
    return sum(x * y for x, y in zip(a, b))

def obj_and_grad(w):
    # Ill-conditioned convex objective: sum_i (10^i * (w_i - 1)^2) + 0.1 * (sum w)^2
    scales = [1.0, 4.0, 16.0, 64.0, 256.0]
    s = sum(w)
    val = sum(0.5 * c * (wi - 1.0) ** 2 for c, wi in zip(scales, w)) + 0.05 * s * s
    grad = [c * (wi - 1.0) + 0.1 * s for c, wi in zip(scales, w)]
    return val, grad

def lbfgs(w0, m=5, steps=20):
    w = list(w0)
    history = []  # list of (s, y, rho)
    val, g = obj_and_grad(w)
    for _ in range(steps):
        if dot(g, g) ** 0.5 < 1e-10:
            break
        q = list(g)
        alphas = []
        for s, y, rho in reversed(history):
            a = rho * dot(s, q)
            alphas.append(a)
            q = [qi - a * yi for qi, yi in zip(q, y)]
        if history:
            s_last, y_last, _ = history[-1]
            gamma = dot(s_last, y_last) / max(dot(y_last, y_last), 1e-12)
            r = [gamma * qi for qi in q]
        else:
            r = list(q)
        for (s, y, rho), a in zip(history, reversed(alphas)):
            b = rho * dot(y, r)
            r = [ri + (a - b) * si for ri, si in zip(r, s)]
        p = [-ri for ri in r]  # search direction
        # Armijo backtracking
        eta = 1.0
        slope = dot(g, p)
        while True:
            w_new = [wi + eta * pi for wi, pi in zip(w, p)]
            val_new, g_new = obj_and_grad(w_new)
            if val_new <= val + 1e-4 * eta * slope or eta < 1e-8:
                break
            eta *= 0.5
        s_k = [wn - wo for wn, wo in zip(w_new, w)]
        y_k = [gn - go for gn, go in zip(g_new, g)]
        sy = dot(s_k, y_k)
        if sy > 1e-12:
            history.append((s_k, y_k, 1.0 / sy))
            if len(history) > m:
                history.pop(0)
        w, val, g = w_new, val_new, g_new
    return val, dot(g, g) ** 0.5

w0 = [0.0] * 5
val_lbfgs, gnorm_lbfgs = lbfgs(w0, m=5, steps=20)
print(f"L-BFGS (20 steps): loss={val_lbfgs:.3e}, ||grad||={gnorm_lbfgs:.3e}")

# Compare with GD (eta = 1/260)
w_gd = list(w0)
for _ in range(20):
    _, g = obj_and_grad(w_gd)
    w_gd = [wi - (1.0 / 260.0) * gi for wi, gi in zip(w_gd, g)]
val_gd, g_gd = obj_and_grad(w_gd)
gnorm_gd = dot(g_gd, g_gd) ** 0.5
print(f"GD     (20 steps): loss={val_gd:.3e}, ||grad||={gnorm_gd:.3e}")
```

---

## 3. Common Pitfalls & Case Study

### Case Study: Switching a Risk GLM from GD to L-BFGS
A fintech underwriting team trained a 180-feature logistic regression model every hour on 500k rows. Their custom PyTorch SGD loop took 14 minutes per run and still drifted by $0.3\%$ in AUC depending on learning-rate decay.

- **Root Cause:** With $d = 180$ features, exact curvature varied by $10^4\times$ across one-hot categoricals and continuous ratios, slowing first-order GD.
- **Fix:** Switching to full-batch L-BFGS ($m = 10$) with Armijo-Wolfe line search converged to gradient norm $< 10^{-7}$ in 28 iterations (11 seconds total), cutting compute cost by $75\times$ and eliminating seed drift.

### Common Pitfalls
1. **Inverting $H_t$ explicitly (`np.linalg.inv(H)`):** Always solve the linear system $H_t p = -g_t$ via Cholesky ($H_t \succ 0$) rather than forming $H_t^{-1}$ explicitly, which is slower and less numerically stable.
2. **Skipping the curvature guard $s_k^T y_k > 0$ in L-BFGS:** If $s_k^T y_k \le 0$ (possible on non-convex functions or flat regions), updating the history destroys positive definiteness of the Hessian approximation.
3. **Using pure Newton ($\eta = 1$) far from the minimum:** Far from $x^*$, $H_t$ may be indefinite or a unit Newton step can overshoot; always pair Newton with backtracking line search or trust-region damping ($H_t + \lambda I$).

---

> [!cheatsheet] Second-Order Methods — Master Cheat Sheet
> ### 1. Newton & Quasi-Newton Equations
> - **Newton Step:** $x_{t+1} = x_t - \eta_t H_t^{-1} g_t$ (local quadratic convergence).
> - **Secant Condition:** $B_{t+1} s_t = y_t$ where $s_t = x_{t+1} - x_t$, $y_t = g_{t+1} - g_t$.
> - **L-BFGS:** Stores $m$ pairs $(s_k, y_k)$ and computes $-H_t^{\text{inv}} g_t$ in $O(md)$ via two-loop recursion.
>
> ### 2. Complexity & Solver Selection
> - **Exact Newton:** $O(d^2)$ memory, $O(d^3)$ per step ($d \le 500$).
> - **L-BFGS:** $O(md)$ memory & time ($500 < d \le 10^5$, deterministic).
> - **SGD / Adam:** $O(d)$ per mini-batch ($d > 10^5$ or stochastic).
>
> ### 3. Engineering Checklist
> - [ ] Use Cholesky solve $H_t p = -g_t$ instead of explicit matrix inversion
> - [ ] Enforce $s_k^T y_k > 0$ before pushing a pair to L-BFGS history
> - [ ] Pair Newton/L-BFGS with backtracking line search and deterministic (full-batch) gradients

---

## Interview questions

> [!interview]
> **Why is Newton's method affine-invariant, and why does that matter in ML?**  
> If we reparameterise $x = A z$ for any invertible matrix $A$, the gradient transforms as $\nabla_z \tilde{f} = A^T g$ and the Hessian as $\nabla_z^2 \tilde{f} = A^T H A$. The Newton step in $z$ is $-(A^T H A)^{-1} (A^T g) = -A^{-1} H^{-1} g$, which maps back to $A \Delta z = -H^{-1} g$ in $x$-space. Thus Newton's trajectory is completely unaffected by feature scaling or linear correlations, unlike gradient descent.

> [!interview]
> **How does L-BFGS achieve $O(md)$ cost per iteration while BFGS costs $O(d^2)$?**  
> BFGS explicitly stores and updates a dense $d \times d$ inverse Hessian matrix. L-BFGS observes that the matrix-vector product $H_t^{\text{inv}} g_t$ only depends on the last $m$ rank-2 updates $(s_k, y_k)$. Using a two-loop recursion over those $m$ vector pairs (with $m \approx 5\text{–}20$), L-BFGS computes the exact same search direction using only dot products and vector additions in $O(md)$ time and memory.

> [!interview]
> **Why is L-BFGS rarely used to train large deep neural networks?**  
> Deep learning relies on noisy mini-batch gradients, which corrupt the gradient differences $y_t = g_{t+1} - g_t$ and frequently violate the curvature condition $s_t^T y_t > 0$. Furthermore, non-convexity and saddle points can produce negative curvature, and line searches require multiple extra forward/backward passes per step.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Second-Order Methods Quiz](/practice/quiz/ml-opt-second-order-newton-lbfgs/).

<details>
<summary><strong>1. What is the exact Newton update when $H_t = \nabla^2 f(x_t) \succ 0$?</strong></summary>

$x_{t+1} = x_t - \eta_t H_t^{-1} \nabla f(x_t)$.
</details>

<details>
<summary><strong>2. How many steps does pure Newton's method ($\eta = 1$) take to minimise a positive-definite quadratic function from any starting point?</strong></summary>

**1 step**, because the second-order Taylor approximation is exact everywhere for a quadratic.
</details>

<details>
<summary><strong>3. What is the per-iteration time complexity of Exact Newton vs. L-BFGS in $d$ dimensions?</strong></summary>

Exact Newton is $O(d^3)$ (solving a $d \times d$ linear system); L-BFGS with history size $m$ is $O(md)$.
</details>

<details>
<summary><strong>4. What curvature condition must hold for a BFGS/L-BFGS pair $(s_k, y_k)$ to preserve positive definiteness?</strong></summary>

$s_k^T y_k > 0$.
</details>

<details>
<summary><strong>5. True or False: Newton's method is invariant to rescaling features by arbitrary positive constants.</strong></summary>

**True.** Newton's method is affine-invariant: $H^{-1} g$ cancels any invertible linear reparameterisation $x = Az$.
</details>

<details>
<summary><strong>6. Why does Gauss-Newton replace the full Hessian with $J^T J$ on nonlinear least squares?</strong></summary>

$J^T J$ is always positive semidefinite and avoids computing second derivatives of the residuals, keeping the search direction a descent direction.
</details>

## Summary

- **Newton's Method:** Uses $H_t^{-1} g_t$ for affine-invariant, locally quadratic convergence in $O(d^3)$ per step.
- **L-BFGS:** Approximates $H_t^{-1} g_t$ in $O(md)$ using $m$ recent $(s_k, y_k)$ pairs via two-loop recursion.
- **Practical Boundaries:** Use Exact Newton for small $d$, L-BFGS for medium deterministic problems, and first-order stochastic methods for large-scale deep learning.
- **Up Next:** [Stochastic Optimisation: SGD, Momentum and Adaptive Methods](../06-stochastic-optimisation-sgd-momentum-and-adaptive-methods/README.md) tackles mini-batch noise, momentum, and Adam at scale.

---

Previous: [Duality and the KKT Conditions](../04-duality-and-the-kkt-conditions/README.md) · Next: [Stochastic Optimisation: SGD, Momentum and Adaptive Methods](../06-stochastic-optimisation-sgd-momentum-and-adaptive-methods/README.md) · Track overview: [Track: Optimisation for ML](../README.md)
