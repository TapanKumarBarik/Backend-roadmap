# Non-Convex Landscapes in Deep Learning

<!-- hero: hld -->
**Track 12: Optimisation for ML · Lesson 8 of 8** · Prerequisites: [Stochastic Optimisation: SGD, Momentum and Adaptive Methods](../06-stochastic-optimisation-sgd-momentum-and-adaptive-methods/README.md)

> [!sixty]
> 1. **In high dimensions ($d \gg 1$), saddle points—not local minima—are the dominant critical points.** A critical point is a local minimum only if all $d$ Hessian eigenvalues are positive ($p^d$ probability), whereas mixed-sign saddles proliferate exponentially.
> 2. **Strict saddle points are easy to escape with SGD noise or perturbed GD.** Any negative Hessian eigenvalue $\lambda_{\min} < 0$ provides a curved escape ridge that stochastic gradient noise kicks iterates off.
> 3. **Overparameterisation creates connected manifolds of near-zero-loss global minima.** Modern deep nets have $d \gg N$, turning isolated traps into wide, mode-connected valleys.
> 4. **Flat minima and implicit bias explain why training generalises without explicit constraints.** SGD noise and residual/norm layers steer iterates toward low-curvature basins that tolerate train-test shifts.
> 5. **Deep learning theory still has open gaps.** Lottery tickets, grokking, edge-of-stability dynamics, and why AdamW outperforms SGD on Transformers are only partially explained.

## Roadmap

Classical convex theory says non-convex optimisation is NP-hard in the worst case—yet engineers routinely train 100-billion-parameter neural networks from random initialisation and hit near-zero training loss reliably. Bridging that paradox requires looking at the geometry of high-dimensional loss surfaces: why saddles replace local minima, how skip connections smooth curvature, and what remains an open frontier.

After this lecture you will be able to:
- Explain why high-dimensional non-convex landscapes are dominated by saddle points rather than bad local minima.
- Contrast strict saddles (escapable via noise) with flat plateaus and degenerate saddles.
- Analyse how architectural choices—residual connections, LayerNorm/BatchNorm, and overparameterisation—reshape the Hessian spectrum.
- Distinguish what optimisation theory explains (escape from saddles, implicit bias in linear/overparameterised nets) from what remains empirical (grokking, edge of stability).

> [!key]
> High-dimensional deep learning works not because the loss is convex, but because overparameterisation and noise eliminate isolated suboptimal basins and push iterates through saddle points into flat, connected valleys.

<!-- play: ml-opt-step-lab -->

---

## Why This Matters

When a deep neural network fails to train—stalling at random-chance loss or spiking to `NaN`—the failure is almost never "stuck in a bad local minimum." Instead, it is usually vanishing/exploding gradients, dead ReLU plateaus, or a sharp Hessian spike exceeding $2/\eta$. Diagnosing these landscape pathologies lets you fix training with architectural and normalisation tools (residual skips, RMSNorm, gradient clipping) rather than endlessly sweeping random seeds.

---

## 1. Architectural & Mathematical Foundations

### 1.1 Why Saddle Points Dominate High Dimensions

Suppose at a critical point ($\nabla f(w) = 0$), the $d$ eigenvalues of $\nabla^2 f(w)$ behave like random draws with probability $p \in (0, 1)$ of being positive.
- **Probability of a local minimum:** All $d$ eigenvalues must be positive: $p^d$. For $p = 0.5, d = 1000$, $0.5^{1000} \approx 10^{-301}$—vanishingly rare!
- **Probability of a saddle point:** Mixed positive and negative eigenvalues occur with probability $1 - p^d - (1-p)^d \approx 1$.

A **strict saddle point** has $\nabla f(w^*) = 0$ and $\lambda_{\min}(\nabla^2 f(w^*)) < -\gamma < 0$. Near a strict saddle, isotropic noise (like mini-batch SGD) perturbs $w$ off the unstable manifold, after which gradient descent slides exponentially fast down the negative-curvature eigenvector.

```mermaid
flowchart TD
    Crit["Stationary Point: grad f(w) = 0"] --> Spec{"Check Hessian\neigenvalues lambda_i"}
    Spec -->|"All lambda_i > 0"| Min["Local / Global Minimum\n(Flat vs Sharp?)"]
    Spec -->|"Some lambda_i < 0"| Saddle["Strict Saddle Point\n(SGD noise escapes!)"]
    Spec -->|"All lambda_i = 0"| Plateau["Flat Plateau / Dead ReLU\n(Zero gradient: stalls!)"]
    Min --> Over{"Overparameterised\n(d >> N)?"}
    Over -->|"Yes"| Valley["Connected Zero-Loss Manifold\n(Mode Connectivity)"]
```

> [!model]
> Imagine a **1,000-dimensional mountain pass**: to be trapped at the bottom of a closed bowl, every single one of the 1,000 compass directions must slope upward. If even one direction slopes downward (a saddle), a random nudge sends you rolling down into a deeper valley.

### 1.2 Hand-Worked Numeric Example: Escaping a 2D Saddle Point

Consider the canonical non-convex saddle function:
$$f(x, y) = \frac{1}{2}x^2 - \frac{1}{2}y^2$$
- Gradient: $\nabla f(x, y) = (x, -y)^T$.
- Hessian: $\nabla^2 f(x, y) = \begin{bmatrix} 1 & 0 \\ 0 & -1 \end{bmatrix}$ ($\lambda_1 = +1, \lambda_2 = -1$).
- **Exact symmetry trap:** Starting at $(x_0, y_0) = (2.0, 0.0)$ with $\eta = 0.2$, GD gives $x_t = 2.0(0.8)^t \to 0$ and $y_t = 0$ forever—trapped at the saddle $(0, 0)$!
- **With tiny perturbation:** If noise nudges $y_0 = 0.01$, then $y_t = 0.01(1.2)^t$ grows exponentially: after 30 steps, $y_{30} = 0.01 \times 1.2^{30} \approx 2.37$, driving $f$ from $0$ down to $-2.81$.

### 1.3 Why Training Still Works: Four Mechanisms

| Mechanism | Geometric Effect on Landscape | Practical Symptom When Missing |
|---|---|---|
| Overparameterisation ($d \gg N$) | Eliminates spurious high-loss local minima; connects global minima into manifolds | Model underfits or gets trapped in high-loss basins |
| Residual Connections ($x + F(x)$) | Smooths Hessian spectrum; prevents chaotic jaggedness | Deep nets (>20 layers) fail to train even with BatchNorm |
| Normalisation (BatchNorm / LayerNorm) | Bounds Lipschitz constant $L$ of gradients; stabilises scale | Loss spikes to `NaN` unless $\eta$ is tiny |
| SGD Noise & Implicit Bias | Escapes strict saddles; prefers flatter, minimum-norm basins | Full-batch GD can get stuck on saddles or sharper minima |

### 1.4 What Theory Still Does Not Fully Explain

1. **Edge of Stability (EoS):** In practice, full-batch GD and SGD often run at $\eta > 2/\lambda_{\max}(\nabla^2 f)$—where classical theory predicts divergence—yet the loss decreases non-monotonically while $\lambda_{\max}$ hovers right around $2/\eta$.
2. **Grokking:** Models can memorise a training set ($100\%$ train accuracy, $0\%$ test accuracy) and then—thousands of steps later under weight decay—suddenly generalise to $100\%$ test accuracy.
3. **Why AdamW beats SGD on Transformers:** Heavy-tailed gradient noise and block-heterogeneous Hessian spectra across attention vs. FFN layers favour adaptive scaling, though a complete proof remains open.

> [!pitfall]
> **Confusing dead-ReLU plateaus with saddle points.** A strict saddle has $\lambda_{\min} < 0$, so small noise escapes it; a dead ReLU neuron outputs $0$ for *all* inputs ($\nabla f = 0, \nabla^2 f = 0$), so neither gradient descent nor small noise can revive it.

---

## 2. Production Implementation & Try It Live

### Try It Live (Browser Python)

Run this pure-Python experiment demonstrating (1) deterministic GD getting trapped at the saddle $(0, 0)$ of $f(x, y) = \frac{1}{2}(x^2 - y^2)$, (2) noisy SGD escaping the saddle exponentially fast, and (3) a flat vs. sharp minimum comparison under weight perturbation:

```python
import random

def saddle_f(x, y):
    return 0.5 * (x * x - y * y)

def saddle_grad(x, y):
    return x, -y

# 1. Deterministic GD starting on the stable manifold y = 0
x, y = 2.0, 0.0
eta = 0.2
for _ in range(30):
    gx, gy = saddle_grad(x, y)
    x -= eta * gx
    y -= eta * gy
print(f"Deterministic GD from (2.0, 0.0): (x, y)=({x:.4e}, {y:.4e}), f={saddle_f(x, y):.4e}")

# 2. Perturbed / Noisy SGD escaping the strict saddle
rng = random.Random(123)
x, y = 2.0, 0.0
for _ in range(30):
    gx, gy = saddle_grad(x, y)
    x -= eta * (gx + rng.gauss(0.0, 0.01))
    y -= eta * (gy + rng.gauss(0.0, 0.01))
print(f"Noisy SGD        from (2.0, 0.0): (x, y)=({x:.4e}, {y:.4e}), f={saddle_f(x, y):.4e}")

# 3. Flat vs Sharp minimum sensitivity under +/- 0.1 weight shift (test shift proxy)
def flat_min(w):
    return 0.5 * (w ** 2)

def sharp_min(w):
    return 50.0 * (w ** 2)

delta = 0.1
print(f"Flat min  loss shift for dw={delta}: {flat_min(delta) - flat_min(0.0):.4f}")
print(f"Sharp min loss shift for dw={delta}: {sharp_min(delta) - sharp_min(0.0):.4f}")
```

---

## 3. Common Pitfalls & Case Study

### Case Study: Resolving Training Stalls in a 48-Layer Vision Backbone
A perception team built a 48-layer convolutional network without residual skip connections, using ReLU activations and standard SGD. Training loss flatlined after 2 epochs at $2.30$ (random chance for 10 classes).

- **Root Cause:** Without skip connections, the product of 48 Jacobians created extreme Hessian conditioning and shattered gradients, leaving most ReLUs saturated at $0$ (zero-gradient plateaus) while remaining layers oscillated wildly.
- **Fix:** Adding residual connections ($x + F(x)$) and pre-activation normalisation collapsed the Hessian spectral spread, allowing SGD + Momentum to converge smoothly to $94.2\%$ accuracy.

### Common Pitfalls
1. **Using zero-variance initialisation on symmetric layers:** Initialising all weights in a hidden layer to the same constant creates exact symmetry saddle points where every neuron receives identical gradients.
2. **Ignoring gradient clipping in deep recurrent/transformer stacks:** Rare sharp ridges ("cliffs") in non-convex landscapes produce huge $\|\nabla f\|$ spikes; clipping $\|\nabla f\|_2 \le 1.0$ prevents a single batch from catapulting weights out of the basin.
3. **Equating lower training loss with better generalisation:** A sharp minimum with training loss $0.001$ can perform worse on test data than a flatter minimum with training loss $0.01$ if test distribution shift moves the loss surface slightly.

---

> [!cheatsheet] Non-Convex Landscapes — Master Cheat Sheet
> ### 1. Critical Point Taxonomy
> - **Local Minimum:** $\nabla f = 0$ and $\nabla^2 f \succ 0$ (all $d$ eigenvalues $> 0$, rare in high $d$).
> - **Strict Saddle:** $\nabla f = 0$ and $\lambda_{\min}(\nabla^2 f) < 0$ (escapable via SGD noise).
> - **Flat Plateau:** $\nabla f = 0$ and $\nabla^2 f = 0$ (e.g., dead ReLU; hard to escape).
>
> ### 2. Landscape Smoothers
> - **Residual Skips ($x + F(x)$):** Preserve gradient flow and smooth Hessian curvature.
> - **Normalisation (LayerNorm/BatchNorm):** Bounds gradient Lipschitz constant $L$.
> - **Overparameterisation ($d \gg N$):** Connects global minima into flat manifolds.
>
> ### 3. Deep Learning Optimisation Checklist
> - [ ] Break symmetry with variance-scaled initialisation (He / Xavier)
> - [ ] Add residual connections and normalisation in deep architectures
> - [ ] Use gradient norm clipping + warmup to survive sharp landscape cliffs
> - [ ] Use weight decay and cosine decay to bias toward flatter, generalisable minima

---

## Interview questions

> [!interview]
> **Why are saddle points much more common than suboptimal local minima in high-dimensional deep learning?**  
> For a critical point ($\nabla f(w) = 0$) in $d$ dimensions to be a local minimum, all $d$ eigenvalues of the Hessian must be positive. If positive and negative curvatures occur with roughly equal probability, the fraction of local minima shrinks exponentially as $2^{-d}$, whereas mixed-sign saddle points dominate almost $100\%$ of critical points. Moreover, strict saddles have negative curvature directions that mini-batch SGD noise easily escapes.

> [!interview]
> **Why do flat minima often generalise better than sharp minima?**  
> Distribution shift between training and test sets slightly shifts the loss landscape in parameter space. At a sharp minimum (large Hessian eigenvalues $\lambda_{\max}$), even a small shift $\Delta w$ causes a large jump in loss ($\approx \frac{1}{2}\Delta w^T H \Delta w$). At a flat minimum (small Hessian eigenvalues), the loss remains low across a wide neighbourhood, preserving test performance.

> [!interview]
> **What is "Edge of Stability" in deep learning optimisation, and how does it challenge classical smoothness theory?**  
> Classical convex theory predicts gradient descent diverges whenever the step size $\eta > 2/\lambda_{\max}(\nabla^2 f)$. In deep neural networks, GD often operates stably in the "Edge of Stability" regime where $\lambda_{\max}$ rises to $\approx 2/\eta$ and hovers there, causing non-monotonic training loss that still decreases over the long run—a phenomenon classical $L$-smoothness bounds do not capture.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Non-Convex Landscapes Quiz](/practice/quiz/ml-opt-non-convex-landscapes/).

<details>
<summary><strong>1. In $d = 1000$ dimensions, if each Hessian eigenvalue at a critical point is positive with probability $0.5$, what is the dominant type of critical point?</strong></summary>

**Saddle points** (probability $\approx 1$, whereas local minima have probability $0.5^{1000} \approx 10^{-301}$).
</details>

<details>
<summary><strong>2. What distinguishes a strict saddle point from a flat plateau?</strong></summary>

A strict saddle has at least one strictly negative Hessian eigenvalue ($\lambda_{\min} < 0$), allowing noise to escape; a flat plateau has $\nabla f = 0$ and $\nabla^2 f = 0$ (zero curvature everywhere).
</details>

<details>
<summary><strong>3. True or False: Overparameterised neural networks ($d \gg N$) typically have isolated, disconnected global minima.</strong></summary>

**False.** Empirically and theoretically, overparameterisation creates connected manifolds ("mode connectivity") of near-zero-loss solutions.
</details>

<details>
<summary><strong>4. How do residual connections ($x + F(x)$) help optimisation in deep networks?</strong></summary>

They create direct gradient highways and dramatically smooth the Hessian spectrum, eliminating chaotic sharp ridges.
</details>

<details>
<summary><strong>5. Why does $f(x, y) = \frac{1}{2}(x^2 - y^2)$ trap deterministic GD initialised at $(2, 0)$?</strong></summary>

Because $y = 0$ has zero gradient along $y$, so deterministic GD stays on the $y = 0$ manifold and converges straight to the saddle $(0, 0)$.
</details>

<details>
<summary><strong>6. Name one empirical phenomenon in deep learning that classical convex/smooth optimisation theory does not fully explain.</strong></summary>

Edge of Stability ($\eta \approx 2/\lambda_{\max}$ non-monotonic descent), grokking (delayed generalisation after memorisation), or why AdamW outperforms SGD on Transformers.
</details>

## Summary

- **Saddles vs. Local Minima:** In high dimensions, strict saddles dominate and are readily escaped by stochastic gradient noise.
- **Architectural Smoothers:** Overparameterisation, residual connections, and normalisation layers flatten curvature and connect zero-loss valleys.
- **Generalisation & Open Questions:** Flat minima and implicit bias explain much of deep learning's success, while Edge of Stability and grokking remain active research frontiers.
- **Track Complete:** Review the full [Track: Optimisation for ML](../README.md) or test your mastery across the quizzes.

---

Previous: [Stochastic Optimisation: SGD, Momentum and Adaptive Methods](../06-stochastic-optimisation-sgd-momentum-and-adaptive-methods/README.md) · Track overview: [Track: Optimisation for ML](../README.md)
