# Gradient Descent: Convergence and Step Sizes

<!-- hero: hld -->
**Track 12: Optimisation for ML · Lesson 3 of 8** · Prerequisites: [Convex Sets and Convex Functions](../01-convex-sets-and-convex-functions/README.md)

> [!sixty]
> 1. **Smoothness ($L$) sets the speed limit for step sizes.** If $\nabla f$ is $L$-Lipschitz continuous, the quadratic upper bound guarantees monotone descent for any step size $\eta \le 1/L$, and divergence above $\eta > 2/L$.
> 2. **Convexity gives $O(1/T)$ convergence; $\mu$-strong convexity gives linear $O((1 - \mu/L)^T)$ convergence.** Strong convexity turns polynomial decay into exponential convergence.
> 3. **Condition number $\kappa = L/\mu$ governs iteration count.** Gradient descent needs $O(\kappa \log(1/\epsilon))$ steps to reach $\epsilon$-accuracy, whereas Nesterov accelerated gradient (NAG) cuts this to $O(\sqrt{\kappa} \log(1/\epsilon))$.
> 4. **Backtracking line search (Armijo rule) removes manual $L$ estimation.** When $L$ is unknown or varies locally, halving $\eta$ until sufficient decrease holds guarantees convergence without overshooting.
> 5. **Subgradient descent on non-smooth convex functions slows to $O(1/\sqrt{T})$.** Without smoothness, constant step sizes stall near kinks and require diminishing schedules $\eta_t \propto 1/\sqrt{t}$.

## Roadmap

Setting the learning rate $\eta$ is the single highest-leverage hyperparameter decision in gradient-based training: too large and the loss explodes; too small and training stalls for days. Rather than guessing $\eta$ by trial and error, convex optimisation theory gives exact step-size bounds and convergence rates in terms of two geometric constants: smoothness $L$ and strong convexity $\mu$.

After this lecture you will be able to:
- Derive the descent lemma from $L$-smoothness and explain why $\eta = 1/L$ guarantees monotone loss reduction.
- Contrast convergence rates across non-smooth convex ($O(1/\sqrt{T})$), smooth convex ($O(1/T)$), and $\mu$-strongly convex ($O(e^{-T/\kappa})$) regimes.
- Implement Armijo backtracking line search to adapt step sizes automatically without knowing $L$ in advance.
- Explain how condition number $\kappa = L/\mu$ slows standard GD and how Nesterov acceleration achieves the $O(\sqrt{\kappa})$ lower bound.

> [!key]
> $L$-smoothness upper-bounds curvature so a step of size $1/L$ always drops the loss by at least $\frac{1}{2L}\|\nabla f(x)\|_2^2$, while $\mu$-strong convexity lower-bounds curvature so every step shrinks error exponentially.

<!-- play: ml-opt-step-lab -->

---

## Why This Matters

In production linear and generalised linear models (e.g., Poisson demand forecasting, Ridge-regularised embeddings, or Cox survival models), engineers often hard-code a fixed learning rate $\eta = 0.01$ across datasets. When a new product category introduces a sparser or higher-magnitude feature, $L$ jumps by $50\times$, $\eta > 2/L$ triggers immediate oscillation or `NaN` overflow, and overnight batch pipelines fail. Conversely, using an overly cautious $\eta = 10^{-5}$ on a well-conditioned problem wastes $99\%$ of compute. Understanding $L$, $\mu$, and Armijo backtracking lets you build self-tuning solvers that converge reliably on every dataset.

---

## 1. Architectural & Mathematical Foundations

### 1.1 $L$-Smoothness and the Descent Lemma

A differentiable function $f: \mathbb{R}^d \to \mathbb{R}$ is **$L$-smooth** ($L > 0$) if its gradient is $L$-Lipschitz continuous:
$$\|\nabla f(y) - \nabla f(x)\|_2 \le L \|y - x\|_2 \quad \forall x, y \in \mathbb{R}^d$$
When $f$ is twice differentiable, this is equivalent to $\lambda_{\max}(\nabla^2 f(x)) \le L$ everywhere. $L$-smoothness implies the **quadratic upper bound (Descent Lemma)**:
$$f(y) \le f(x) + \nabla f(x)^T (y - x) + \frac{L}{2} \|y - x\|_2^2$$

Plugging in the gradient descent update $y = x_{t+1} = x_t - \eta \nabla f(x_t)$ gives:
$$f(x_{t+1}) \le f(x_t) - \eta \left(1 - \frac{L\eta}{2}\right) \|\nabla f(x_t)\|_2^2$$

Choosing $\eta = \frac{1}{L}$ (the exact minimiser of the right-hand side) yields guaranteed monotone decrease:
$$f(x_{t+1}) \le f(x_t) - \frac{1}{2L} \|\nabla f(x_t)\|_2^2$$
If $\eta > \frac{2}{L}$, the coefficient $(1 - \frac{L\eta}{2})$ becomes negative and gradient descent can **diverge**.

```mermaid
flowchart TD
    Init["Start at x_t, step size eta"] --> Smooth{"Is eta <= 1/L\n(or Armijo satisfied)?"}
    Smooth -->|"No (overshoot)"| Shrink["Halve step size: eta <- beta * eta"]
    Shrink --> Smooth
    Smooth -->|"Yes (descent lemma)"| Update["x_(t+1) = x_t - eta * grad f(x_t)"]
    Update --> Check{"||grad f|| <= tol?"}
    Check -->|"No"| Init
    Check -->|"Yes"| Done["Converged to x*"]
```

> [!model]
> Think of $L$-smoothness as fitting a **parabolic bowl above your current position**: as long as you step to the bottom of that upper-bounding parabola ($\eta = 1/L$), the true function is guaranteed to be at least as low as the parabola's bottom.

### 1.2 Convergence Rates by Function Class

| Function Class | Step Size $\eta$ | Error Bound after $T$ Steps | Iterations for $\epsilon$-Accuracy |
|---|---|---|---|
| Convex, $G$-Lipschitz (non-smooth) | $\eta_t \propto 1/\sqrt{t}$ | $f(\bar{x}_T) - f(x^*) \le O(1/\sqrt{T})$ | $O(1/\epsilon^2)$ |
| Convex, $L$-smooth | $\eta = 1/L$ | $f(x_T) - f(x^*) \le \frac{L\|x_0 - x^*\|_2^2}{2T}$ | $O(L/\epsilon)$ |
| $\mu$-Strongly Convex, $L$-smooth | $\eta = 1/L$ | $\|x_T - x^*\|_2^2 \le \left(1 - \frac{\mu}{L}\right)^T \|x_0 - x^*\|_2^2$ | $O(\kappa \log(1/\epsilon))$ |
| $\mu$-Strongly Convex, $L$-smooth (Optimal $\eta$) | $\eta = \frac{2}{L + \mu}$ | $\|x_T - x^*\|_2^2 \le \left(\frac{\kappa - 1}{\kappa + 1}\right)^{2T} \|x_0 - x^*\|_2^2$ | $O(\kappa \log(1/\epsilon))$ |
| Nesterov Accelerated GD (Strongly Convex) | $\eta = 1/L$, $\beta = \frac{\sqrt{\kappa}-1}{\sqrt{\kappa}+1}$ | $f(x_T) - f(x^*) \le O\left((1 - 1/\sqrt{\kappa})^T\right)$ | $O(\sqrt{\kappa} \log(1/\epsilon))$ |

### 1.3 Hand-Worked Numeric Example: Step Size Stability & Contraction

Consider the 1D strongly convex quadratic:
$$f(x) = \frac{1}{2}(4 x^2) = 2x^2, \quad f'(x) = 4x, \quad f''(x) = 4$$
Here $\mu = L = 4$, so $\kappa = 1$ and the global minimum is $x^* = 0$. Starting at $x_0 = 3.0$:
- **Optimal step ($\eta = 1/L = 0.25$):** $x_1 = 3.0 - 0.25(4 \cdot 3.0) = 0.0$. Exact convergence in **1 step**.
- **Safe under-step ($\eta = 0.1 < 1/L$):** $x_1 = 3.0 - 0.1(12) = 1.8$, $x_2 = 1.08$ — contracts by $(1 - 0.4) = 0.6$ per step.
- **Oscillating step ($\eta = 0.4 \in (1/L, 2/L)$):** $x_1 = 3.0 - 0.4(12) = -1.8$, $x_2 = +1.08$ — overshoots $0$ and flips sign every step, still converging because $|1 - 4(0.4)| = 0.6 < 1$.
- **Divergent step ($\eta = 0.6 > 2/L = 0.5$):** $x_1 = 3.0 - 0.6(12) = -4.2$, $x_2 = +5.88$ — grows by $|-1.4|^t \to \infty$.

### 1.4 Armijo Backtracking Line Search

When $L$ is unknown, start each iteration with an optimistic $\eta = \eta_{\text{init}}$ and shrink $\eta \leftarrow \beta \eta$ ($\beta \in (0, 1)$, e.g., $0.5$) until the **Armijo sufficient-decrease condition** holds:
$$f(x_t - \eta \nabla f(x_t)) \le f(x_t) - c \, \eta \|\nabla f(x_t)\|_2^2 \quad (\text{typically } c \in [10^{-4}, 0.5])$$
This guarantees $\eta$ automatically adapts to local curvature without ever computing a Hessian.

> [!pitfall]
> **Using a fixed learning rate on objectives whose Hessian norm grows with $\|x\|$, or where $L$ is unknown.** Even on convex functions like $f(x) = e^x + e^{-x}$, $\nabla^2 f(x)$ is unbounded globally, so a fixed $\eta$ that works near $0$ can diverge from a distant initialisation; Armijo backtracking prevents this.

---

## 2. Production Implementation & Try It Live

### Try It Live (Browser Python)

Run this pure-Python benchmark comparing fixed-step GD, optimal-step GD, Armijo backtracking line search, and Nesterov Accelerated Gradient (NAG) on an ill-conditioned 2D quadratic ($\kappa = 50$):

```python
def quad_f(w, kappa=50.0):
    return 0.5 * (w[0]**2 + kappa * w[1]**2)

def quad_grad(w, kappa=50.0):
    return [w[0], kappa * w[1]]

def run_gd(eta, steps=100, kappa=50.0):
    w = [10.0, 2.0]
    for _ in range(steps):
        g = quad_grad(w, kappa)
        w = [w[0] - eta * g[0], w[1] - eta * g[1]]
    return quad_f(w, kappa)

def run_armijo(steps=100, kappa=50.0, beta=0.5, c=1e-4):
    w = [10.0, 2.0]
    backtracks = 0
    for _ in range(steps):
        g = quad_grad(w, kappa)
        gnorm2 = g[0]**2 + g[1]**2
        f_curr = quad_f(w, kappa)
        eta = 1.0
        while quad_f([w[0] - eta * g[0], w[1] - eta * g[1]], kappa) > f_curr - c * eta * gnorm2:
            eta *= beta
            backtracks += 1
        w = [w[0] - eta * g[0], w[1] - eta * g[1]]
    return quad_f(w, kappa), backtracks

def run_nag(steps=100, kappa=50.0):
    L, mu = kappa, 1.0
    eta = 1.0 / L
    beta = (kappa**0.5 - 1.0) / (kappa**0.5 + 1.0)
    x = [10.0, 2.0]
    y = [10.0, 2.0]
    for _ in range(steps):
        g = quad_grad(y, kappa)
        x_next = [y[0] - eta * g[0], y[1] - eta * g[1]]
        y = [x_next[0] + beta * (x_next[0] - x[0]), x_next[1] + beta * (x_next[1] - x[1])]
        x = x_next
    return quad_f(x, kappa)

print(f"GD (eta=1/L=0.02)   loss after 100 steps: {run_gd(1.0/50.0):.6e}")
print(f"GD (opt 2/(L+mu))   loss after 100 steps: {run_gd(2.0/51.0):.6e}")
arm_loss, bt = run_armijo()
print(f"Armijo Backtracking loss after 100 steps: {arm_loss:.6e} (backtracks={bt})")
print(f"Nesterov (NAG)      loss after 100 steps: {run_nag():.6e}")
```

---

## 3. Common Pitfalls & Case Study

### Case Study: Learning Rate Overshoot in Large-Scale Ridge Regression
An ads-ranking team trained a 500k-feature Ridge regression model using full-batch gradient descent with $\eta = 0.05$. On 90% of daily snapshots it converged cleanly, but on Mondays (when weekend traffic spiked a sparse indicator feature) the loss diverged to `1e18` within 10 steps.

- **Root Cause:** The Lipschitz constant $L = \lambda_{\max}(X^T X / N) + \lambda$ spiked from $28$ to $62$ on Monday snapshots, pushing $\eta = 0.05$ close to or past $2/L \approx 0.032$.
- **Fix:** Replacing the fixed step size with Armijo backtracking (initialised at $\eta = 0.1$) eliminated all Monday divergences and cut average runtime by $2.3\times$ because $\eta$ automatically expanded when curvature was gentle.

### Common Pitfalls
1. **Confusing $O(1/T)$ and $O(1/\sqrt{T})$ regimes:** Adding even a tiny $\ell_2$ penalty ($\mu > 0$) upgrades convergence from $O(1/T)$ to exponential $O((1-\mu/L)^T)$, whereas adding an $\ell_1$ penalty without proximal steps drops you to $O(1/\sqrt{T})$.
2. **Checking $\eta < 2/L$ only at initialisation:** For non-quadratic smooth objectives (like logistic regression or neural nets), curvature varies across parameter space; a step size safe at $x_0$ can overshoot near steeper regions unless line search or adaptive scaling is used.
3. **Resetting $\eta_{\text{init}}$ too small in Armijo:** If $\eta_{\text{init}}$ is too conservative, backtracking never tests larger steps; start slightly optimistic (or reuse $2 \eta_{t-1}$) so the solver exploits flat regions.

---

> [!cheatsheet] GD Convergence & Step Sizes — Master Cheat Sheet
> ### 1. Smoothness & Stability Bounds
> - **$L$-Smoothness:** $\|\nabla f(y) - \nabla f(x)\|_2 \le L\|y - x\|_2 \iff \nabla^2 f(x) \preceq L I$.
> - **Safe Step Size:** $\eta = 1/L$ guarantees monotone decrease $f(x_{t+1}) \le f(x_t) - \frac{1}{2L}\|\nabla f(x_t)\|_2^2$.
> - **Divergence Threshold:** $\eta > 2/L$ can diverge on quadratic bowls.
>
> ### 2. Convergence Rates ($T$ steps, $\kappa = L/\mu$)
> - **Non-smooth convex:** $O(1/\sqrt{T})$ ($O(1/\epsilon^2)$ steps).
> - **Smooth convex:** $O(1/T)$ ($O(L/\epsilon)$ steps).
> - **$\mu$-Strongly convex & $L$-smooth:** $O((1 - \mu/L)^T)$ ($O(\kappa \log(1/\epsilon))$ steps).
> - **Nesterov Accelerated GD:** $O(\sqrt{\kappa} \log(1/\epsilon))$ steps.
>
> ### 3. Step-Size Checklist
> - [ ] Estimate $L$ (e.g., via power iteration on $X^T X / N$) or use Armijo backtracking
> - [ ] Verify $f(x_{t+1}) \le f(x_t) - c\eta\|\nabla f(x_t)\|_2^2$ before accepting a step
> - [ ] Use Nesterov momentum when $\kappa \gg 1$ to reduce $\kappa$ dependence to $\sqrt{\kappa}$

---

## Interview questions

> [!interview]
> **Derive the maximum stable step size $\eta$ for gradient descent on an $L$-smooth convex function.**  
> By the Descent Lemma, $f(x - \eta \nabla f(x)) \le f(x) - \eta \|\nabla f(x)\|_2^2 + \frac{L\eta^2}{2}\|\nabla f(x)\|_2^2 = f(x) - \eta(1 - \frac{L\eta}{2})\|\nabla f(x)\|_2^2$. For guaranteed decrease on every non-stationary point, we need $1 - \frac{L\eta}{2} > 0 \implies \eta < \frac{2}{L}$, with the largest guaranteed single-step drop at $\eta = \frac{1}{L}$.

> [!interview]
> **How does Nesterov Accelerated Gradient (NAG) improve over standard gradient descent on ill-conditioned problems?**  
> Standard GD on a $\mu$-strongly convex, $L$-smooth function takes $O(\kappa \log(1/\epsilon))$ iterations where $\kappa = L/\mu$. NAG evaluates the gradient at an extrapolated lookahead point $y_t = x_t + \beta(x_t - x_{t-1})$ with $\beta = \frac{\sqrt{\kappa}-1}{\sqrt{\kappa}+1}$, dampening oscillations across high-curvature axes while accelerating along flat valleys, reducing iteration complexity to the information-theoretic optimal $O(\sqrt{\kappa} \log(1/\epsilon))$.

> [!interview]
> **When should you use Armijo backtracking line search instead of a fixed step size $\eta$?**  
> Use Armijo backtracking whenever $L$ is expensive to compute globally or varies widely across the domain (such as in logistic regression, Poisson regression, or L-BFGS). Backtracking tests $f(x_t - \eta \nabla f(x_t)) \le f(x_t) - c\eta\|\nabla f(x_t)\|_2^2$ and halves $\eta$ only when needed, guaranteeing convergence without manual tuning.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question GD Convergence & Step Sizes Quiz](/practice/quiz/ml-opt-gd-convergence-step-sizes/).

<details>
<summary><strong>1. For an $L$-smooth function, what step size $\eta$ maximises the guaranteed per-step decrease in the Descent Lemma?</strong></summary>

$\eta = 1/L$, which gives $f(x_{t+1}) \le f(x_t) - \frac{1}{2L}\|\nabla f(x_t)\|_2^2$.
</details>

<details>
<summary><strong>2. What happens on $f(x) = \frac{1}{2} L x^2$ if you choose $\eta > 2/L$?</strong></summary>

The contraction factor $|1 - \eta L|$ exceeds $1$, so $x_t$ oscillates with exponentially growing magnitude and diverges.
</details>

<details>
<summary><strong>3. How many iterations does standard GD need to reach $\epsilon$-accuracy on a $\mu$-strongly convex, $L$-smooth objective?</strong></summary>

$O(\kappa \log(1/\epsilon))$, where $\kappa = L/\mu$.
</details>

<details>
<summary><strong>4. How does Nesterov Accelerated Gradient change the dependence on $\kappa$?</strong></summary>

It improves the iteration complexity from $O(\kappa \log(1/\epsilon))$ to $O(\sqrt{\kappa} \log(1/\epsilon))$.
</details>

<details>
<summary><strong>5. True or False: Subgradient descent on a non-smooth convex function with a constant step size $\eta$ always converges to the exact minimum $f(x^*)$.</strong></summary>

**False.** With a constant step size, subgradient descent only converges to within an $O(\eta)$ neighbourhood of $f(x^*)$; diminishing step sizes ($\eta_t \propto 1/\sqrt{t}$) are required for exact convergence.
</details>

<details>
<summary><strong>6. What condition does Armijo backtracking check before accepting a step?</strong></summary>

$f(x_t - \eta \nabla f(x_t)) \le f(x_t) - c\,\eta\|\nabla f(x_t)\|_2^2$ for a small constant $c \in (0, 1)$.
</details>

## Summary

- **Descent Lemma:** $L$-smoothness guarantees monotone progress for $\eta \le 1/L$ and stability for $\eta < 2/L$.
- **Regimes:** Non-smooth convex converges at $O(1/\sqrt{T})$, smooth convex at $O(1/T)$, and strongly convex at exponential $O((1-\mu/L)^T)$.
- **Acceleration & Line Search:** Nesterov momentum reduces $\kappa$ to $\sqrt{\kappa}$, while Armijo backtracking adapts $\eta$ automatically.
- **Up Next:** [Constrained Optimisation and Lagrange Multipliers](../03-constrained-optimisation-and-lagrange-multipliers/README.md) introduces equality constraints and the geometry of the Lagrangian.

---

Previous: [Convex Sets and Convex Functions](../01-convex-sets-and-convex-functions/README.md) · Next: [Constrained Optimisation and Lagrange Multipliers](../03-constrained-optimisation-and-lagrange-multipliers/README.md) · Track overview: [Track: Optimisation for ML](../README.md)
