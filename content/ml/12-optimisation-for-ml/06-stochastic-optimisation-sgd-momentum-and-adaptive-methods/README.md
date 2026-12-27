# Stochastic Optimisation: SGD, Momentum and Adaptive Methods

<!-- hero: hld -->
**Track 12: Optimisation for ML · Lesson 7 of 8** · Prerequisites: [Second-Order Methods: Newton and Quasi-Newton](../05-second-order-methods-newton-and-quasi-newton/README.md)

> [!sixty]
> 1. **Mini-batch SGD trades gradient variance for $O(N/B)$ speedups.** Each mini-batch gradient $g_t = \frac{1}{B}\sum_{i \in \mathcal{B}_t} \nabla \ell_i(w_t)$ is an unbiased estimator ($\mathbb{E}[g_t] = \nabla f(w_t)$) with variance scaling as $\sigma^2 / B$.
> 2. **Noise helps and hurts: it escapes shallow traps but prevents exact convergence at fixed $\eta$.** Constant-step SGD settles in an $O(\eta \sigma^2)$ noise ball around $w^*$; cosine or $1/\sqrt{t}$ decay shrinks the ball.
> 3. **Momentum (Polyak & Nesterov) acts as a low-pass filter on noisy gradients.** Accumulating velocity $v_t = \beta v_{t-1} + g_t$ cancels orthogonal zig-zagging and amplifies consistent valley directions by $\frac{1}{1-\beta}$.
> 4. **Adam combines per-coordinate momentum ($m_t$) with RMSProp curvature scaling ($v_t$) and bias correction.** Dividing by $\sqrt{\hat{v}_t} + \epsilon$ normalises step sizes across sparse and dense parameters.
> 5. **AdamW decouples weight decay from the adaptive gradient.** Standard L2 regularisation inside Adam gets divided by $\sqrt{\hat{v}_t}$, weakening decay on high-gradient weights; AdamW applies $-\eta \lambda w_t$ directly.

## Roadmap

Modern datasets have $N \sim 10^7\text{–}10^{12}$ samples and $d \sim 10^7\text{–}10^{11}$ parameters—making full-batch gradients and $O(d^2)$ Hessians completely impossible. Stochastic first-order methods (SGD, Momentum, AdamW) power virtually all large-scale ML and deep learning, turning noisy mini-batch estimates into fast, generalisable training trajectories.

After this lecture you will be able to:
- Derive the variance-reduction effect of mini-batch size $B$ and the linear scaling rule for learning rates.
- Explain why constant-step SGD stalls in a noise ball and how learning-rate schedules (warmup + cosine decay) resolve it.
- Implement Polyak momentum, RMSProp, Adam (with bias correction), and decoupled AdamW from scratch.
- Diagnose when to choose AdamW (transformers, sparse embeddings, NLP) vs. SGD + Momentum (vision ResNets, generalisation-sensitive tasks).

> [!key]
> Momentum smooths gradient direction over time ($m_t$), while adaptive methods normalise gradient magnitude per coordinate ($\sqrt{v_t}$)—and AdamW keeps weight decay decoupled from that scaling.

<!-- play: ml-opt-step-lab -->

---

## Why This Matters

In LLM pretraining and recommender systems, a single misconfigured optimiser detail—such as using coupled L2 weight decay in Adam instead of decoupled AdamW, or omitting bias correction in early steps—can silently degrade validation perplexity or cause early attention-layer divergence. Understanding the exact update equations of SGD, Momentum, RMSProp, and AdamW lets you tune learning-rate warmup, batch-size scaling, and weight decay with mathematical precision.

---

## 1. Architectural & Mathematical Foundations

### 1.1 Mini-Batch SGD: Unbiasedness & Variance

For empirical risk $f(w) = \frac{1}{N}\sum_{i=1}^N \ell_i(w)$, sampling a mini-batch $\mathcal{B}_t$ of size $B$ uniformly gives:
$$g_t = \frac{1}{B}\sum_{i \in \mathcal{B}_t} \nabla \ell_i(w_t), \qquad \mathbb{E}[g_t] = \nabla f(w_t), \qquad \text{Var}(g_t) \approx \frac{\sigma^2}{B}$$

On a $\mu$-strongly convex, $L$-smooth objective with constant step size $\eta \le 1/L$:
$$\mathbb{E}[\|w_t - w^*\|_2^2] \le (1 - \eta \mu)^t \|w_0 - w^*\|_2^2 + \frac{\eta \sigma^2}{\mu B}$$
The first term decays exponentially, while the second term is an irreducible **noise floor** proportional to $\frac{\eta \sigma^2}{\mu B}$. Shrinking $\eta$ (via cosine decay or $\eta_t \propto 1/t$) collapses the noise floor to zero.

```mermaid
flowchart TD
    Batch["Sample Mini-Batch B_t\ng_t = mean grad l_i(w_t)"] --> First["1st Moment (Momentum):\nm_t = beta1 * m_(t-1) + (1 - beta1) * g_t"]
    Batch --> Second["2nd Moment (RMS):\nv_t = beta2 * v_(t-1) + (1 - beta2) * g_t^2"]
    First --> Bias1["Bias Correct:\nm_hat = m_t / (1 - beta1^t)"]
    Second --> Bias2["Bias Correct:\nv_hat = v_t / (1 - beta2^t)"]
    Bias1 --> Step["Adaptive Step:\n- eta * m_hat / (sqrt(v_hat) + eps)"]
    Bias2 --> Step
    Step --> Decay["AdamW Decoupled Decay:\nw_(t+1) = w_t - eta*lam*w_t + Step"]
```

> [!model]
> Think of SGD as **a hiker with a shaky compass** (batch noise), Momentum as **a heavy bowling ball** whose inertia averages out random compass jitters while building speed down a steady slope, and Adam as **a smart shock absorber** that shrinks steps on bumpy, high-gradient coordinates while boosting steps on flat, rare coordinates.

### 1.2 Heavy-Ball Momentum & Nesterov Momentum

Polyak's Heavy-Ball momentum ($\beta \approx 0.9$) updates:
$$m_t = \beta m_{t-1} + g_t, \qquad w_{t+1} = w_t - \eta m_t$$
If $g_t = g$ is constant, $m_t$ converges to $\frac{g}{1 - \beta} = 10 g$ (for $\beta = 0.9$), boosting progress along persistent directions while high-frequency oscillations cancel out.

### 1.3 Adaptive Methods: AdaGrad, RMSProp, Adam, and AdamW

- **AdaGrad:** Accumulates all past squared gradients $v_t = v_{t-1} + g_t^2$ and scales by $\frac{\eta}{\sqrt{v_t} + \epsilon}$. Great for sparse features, but $v_t$ grows monotonically so learning stops prematurely in deep nets.
- **RMSProp:** Uses an exponential moving average (EMA) $v_t = \beta_2 v_{t-1} + (1 - \beta_2) g_t^2$ ($\beta_2 \approx 0.999$) so old curvature fades.
- **Adam:** Combines momentum EMA $m_t$ ($\beta_1 = 0.9$) and RMSProp EMA $v_t$ ($\beta_2 = 0.999$) with **bias correction** (crucial when $t$ is small and $m_0 = v_0 = 0$):
  $$\hat{m}_t = \frac{m_t}{1 - \beta_1^t}, \qquad \hat{v}_t = \frac{v_t}{1 - \beta_2^t}, \qquad w_{t+1} = w_t - \eta \frac{\hat{m}_t}{\sqrt{\hat{v}_t} + \epsilon}$$
- **AdamW (Decoupled Weight Decay):** In standard Adam, adding $\frac{\lambda}{2}\|w\|_2^2$ to the loss puts $\lambda w_t$ inside $g_t$, which gets divided by $\sqrt{\hat{v}_t}$—weakening regularisation on large-gradient weights. AdamW decouples it:
  $$w_{t+1} = (1 - \eta \lambda) w_t - \eta \frac{\hat{m}_t}{\sqrt{\hat{v}_t} + \epsilon}$$

### 1.4 Hand-Worked Numeric Example: Adam Bias Correction at $t = 1$

Suppose $w_0 = 1.0$, $g_1 = 2.0$, $\beta_1 = 0.9$, $\beta_2 = 0.999$, $\eta = 0.1$, $\epsilon = 10^{-8}$, with $m_0 = 0, v_0 = 0$:
1. $m_1 = 0.9(0) + 0.1(2.0) = 0.2$
2. $v_1 = 0.999(0) + 0.001(2.0^2) = 0.004$
3. **Without bias correction:** step would be $0.1 \times \frac{0.2}{\sqrt{0.004}} = 0.1 \times \frac{0.2}{0.06325} \approx 0.316$ (artificially inflated!).
4. **With bias correction:** $\hat{m}_1 = \frac{0.2}{1 - 0.9} = 2.0$, $\hat{v}_1 = \frac{0.004}{1 - 0.999} = 4.0$, so step is $0.1 \times \frac{2.0}{\sqrt{4.0}} = 0.1$—exact scale invariance!

### 1.5 Optimiser Comparison Table

| Optimiser | Memory / Param | Handles Sparse Grads? | Typical Learning Rate | Best Domain |
|---|---|---|---|---|
| SGD (no momentum) | $0$ extra | Poor | $0.01\text{–}0.1$ | Simple convex / theoretical baselines |
| SGD + Momentum | $1\times$ ($m_t$) | Poor | $0.01\text{–}0.1$ | CNNs / Vision (sharp generalisation) |
| RMSProp | $1\times$ ($v_t$) | Good | $10^{-3}$ | RNNs, non-stationary RL targets |
| Adam | $2\times$ ($m_t, v_t$) | Excellent | $10^{-4}\text{–}10^{-3}$ | General DL (avoid L2 penalty!) |
| AdamW | $2\times$ ($m_t, v_t$) | Excellent | $10^{-4}\text{–}3\times 10^{-3}$ | Transformers, LLMs, tabular DL |

> [!pitfall]
> **Using L2 regularisation (`weight_decay` in naive Adam) instead of decoupled AdamW.** Coupled L2 gets scaled down by $1/\sqrt{\hat{v}_t}$ on coordinates with large historical gradients, leading to under-regularised weights and worse validation accuracy.

---

## 2. Production Implementation & Try It Live

### Try It Live (Browser Python)

Run this pure-Python simulation comparing **SGD**, **SGD + Momentum**, and **AdamW** on a noisy, ill-conditioned 2D mini-batch quadratic ($w_1$ has curvature $1$, $w_2$ has curvature $50$, with stochastic gradient noise):

```python
import math
import random

def noisy_grad(w, rng):
    # True loss: 0.5 * (w1^2 + 50 * w2^2), plus zero-mean mini-batch noise
    return [
        w[0] + rng.gauss(0.0, 0.5),
        50.0 * w[1] + rng.gauss(0.0, 2.0),
    ]

def true_loss(w):
    return 0.5 * (w[0] ** 2 + 50.0 * w[1] ** 2)

def run_sgd(steps=200, eta=0.02):
    rng = random.Random(7)
    w = [5.0, 1.0]
    for _ in range(steps):
        g = noisy_grad(w, rng)
        w = [w[0] - eta * g[0], w[1] - eta * g[1]]
    return true_loss(w), w

def run_momentum(steps=200, eta=0.02, beta=0.9):
    rng = random.Random(7)
    w = [5.0, 1.0]
    m = [0.0, 0.0]
    for _ in range(steps):
        g = noisy_grad(w, rng)
        m = [beta * m[0] + g[0], beta * m[1] + g[1]]
        w = [w[0] - eta * m[0], w[1] - eta * m[1]]
    return true_loss(w), w

def run_adamw(steps=200, eta=0.1, b1=0.9, b2=0.999, eps=1e-8, wd=0.01):
    rng = random.Random(7)
    w = [5.0, 1.0]
    m = [0.0, 0.0]
    v = [0.0, 0.0]
    for t in range(1, steps + 1):
        g = noisy_grad(w, rng)
        for i in range(2):
            m[i] = b1 * m[i] + (1.0 - b1) * g[i]
            v[i] = b2 * v[i] + (1.0 - b2) * (g[i] ** 2)
            m_hat = m[i] / (1.0 - b1 ** t)
            v_hat = v[i] / (1.0 - b2 ** t)
            w[i] = w[i] * (1.0 - eta * wd) - eta * m_hat / (math.sqrt(v_hat) + eps)
    return true_loss(w), w

for name, fn in [("SGD", run_sgd), ("Momentum", run_momentum), ("AdamW", run_adamw)]:
    loss, w = fn()
    print(f"{name:8s}: true_loss={loss:.4f}, w=({w[0]:+.3f}, {w[1]:+.3f})")
```

---

## 3. Common Pitfalls & Case Study

### Case Study: Batch-Size Scaling Failure in Distributed Training
A vision team scaled training from 1 GPU (batch size $256$, $\eta = 0.1$) to 8 GPUs (effective batch size $2048$) while keeping $\eta = 0.1$. Validation accuracy dropped by $1.8\%$ for the same number of epochs.

- **Root Cause:** Increasing batch size $8\times$ cut the number of optimiser updates per epoch by $8\times$, while the variance $\sigma^2/B$ also dropped $8\times$. With $\eta = 0.1$, the model took $8\times$ fewer steps per epoch and under-trained.
- **Fix:** Applying the **Linear Scaling Rule** ($\eta \leftarrow 8 \times 0.1 = 0.8$) paired with a 5-epoch linear warmup (to avoid early instability at high $\eta$) recovered the full $1.8\%$ accuracy while cutting wall-clock time by $7.2\times$.

### Common Pitfalls
1. **Using Adam without warmup on Transformers:** Early mini-batches can have wildly skewed second-moment estimates $v_t$ near attention/LayerNorm layers; a linear warmup over 500–2,000 steps prevents early divergence.
2. **Forgetting `3x` memory overhead of AdamW:** Storing FP32 weights + FP32 $m_t$ + FP32 $v_t$ requires 12 bytes per parameter (16 bytes with gradients)—dominating GPU VRAM on large models.
3. **Comparing SGD and AdamW with the same learning rate:** SGD typically uses $\eta \in [0.01, 0.1]$, whereas AdamW normalises gradients to $O(1)$ and typically uses $\eta \in [10^{-4}, 3 \times 10^{-3}]$.

---

> [!cheatsheet] Stochastic Optimisation — Master Cheat Sheet
> ### 1. Core Update Equations
> - **SGD:** $w_{t+1} = w_t - \eta_t g_t$, $\text{Var}(g_t) = \sigma^2 / B$.
> - **Momentum:** $m_t = \beta m_{t-1} + g_t$, $w_{t+1} = w_t - \eta m_t$.
> - **AdamW:** $\hat{m}_t = \frac{m_t}{1-\beta_1^t}$, $\hat{v}_t = \frac{v_t}{1-\beta_2^t}$, $w_{t+1} = (1-\eta\lambda)w_t - \eta \frac{\hat{m}_t}{\sqrt{\hat{v}_t}+\epsilon}$.
>
> ### 2. Scaling & Scheduling Rules
> - **Linear Scaling (SGD):** When batch size $B \to k B$, scale $\eta \to k \eta$ with linear warmup.
> - **Square-Root Scaling (Adam):** Scale $\eta \to \sqrt{k}\,\eta$ when increasing $B$ by $k$.
>
> ### 3. Production Checklist
> - [ ] Use `AdamW` (decoupled weight decay), not coupled L2 in `Adam`
> - [ ] Pair large-batch training with linear warmup + cosine decay
> - [ ] Account for $2\times$ optimiser state memory ($m_t, v_t$) in GPU VRAM budgets

---

## Interview questions

> [!interview]
> **Why does Adam need bias correction ($\hat{m}_t = m_t / (1-\beta_1^t)$, $\hat{v}_t = v_t / (1-\beta_2^t)$)?**  
> Because $m_0$ and $v_0$ are initialised to $0$. At step $t = 1$ with $\beta_2 = 0.999$, $v_1 = 0.001 g_1^2$, which under-estimates the true second moment $\mathbb{E}[g^2]$ by $1000\times$ and would blow up the step size $m_1/\sqrt{v_1}$. Dividing by $1 - \beta_1^t$ and $1 - \beta_2^t$ makes $\hat{m}_t$ and $\hat{v}_t$ unbiased estimators of the first and second moments from step 1 onward.

> [!interview]
> **What is the difference between L2 regularisation in Adam and decoupled weight decay in AdamW?**  
> In Adam with L2 regularisation, $\lambda w_t$ is added to the gradient $g_t$, so it enters $m_t$ and $v_t$ and gets divided by $\sqrt{\hat{v}_t} + \epsilon$. Weights with large historical gradients receive weaker effective decay. AdamW removes $\lambda w_t$ from $g_t$ and applies $w_t \leftarrow (1 - \eta \lambda) w_t$ directly, giving uniform exponential decay across all parameters.

> [!interview]
> **Why does constant-learning-rate SGD fail to converge to $w^*$ even on a strongly convex objective?**  
> Even at $w_t = w^*$, individual mini-batch gradients $g_t$ are non-zero whenever samples disagree ($\sigma^2 > 0$). With a fixed $\eta$, SGD bounces in a stationary noise ball of radius $O(\frac{\eta \sigma^2}{\mu B})$. Decaying $\eta_t \to 0$ (e.g., cosine or $1/t$) is required to shrink that ball to zero.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Stochastic Optimisation Quiz](/practice/quiz/ml-opt-stochastic-sgd-adam/).

<details>
<summary><strong>1. How does doubling the mini-batch size $B$ affect the variance of the stochastic gradient estimator $g_t$?</strong></summary>

It cuts the gradient variance in half ($\text{Var}(g_t) \propto \sigma^2 / B$).
</details>

<details>
<summary><strong>2. What is the effective amplification factor of Polyak momentum ($\beta = 0.9$) along a constant gradient direction?</strong></summary>

$\frac{1}{1 - \beta} = \frac{1}{0.1} = 10\times$.
</details>

<details>
<summary><strong>3. Why did AdaGrad often stop learning early in deep neural networks?</strong></summary>

Because $v_t = \sum_{\tau=1}^t g_\tau^2$ accumulates all squared gradients monotonically without decay, shrinking the effective step size $\eta/\sqrt{v_t}$ toward zero.
</details>

<details>
<summary><strong>4. True or False: In AdamW, weight decay $\lambda w_t$ is divided by $\sqrt{\hat{v}_t} + \epsilon$.</strong></summary>

**False.** AdamW decouples weight decay from the adaptive gradient step, applying $-\eta \lambda w_t$ directly.
</details>

<details>
<summary><strong>5. What happens to Adam's step size at $t = 1$ if bias correction is omitted?</strong></summary>

Because $v_1 = (1-\beta_2) g_1^2$ is $1000\times$ too small (for $\beta_2 = 0.999$), the un-corrected step is artificially inflated.
</details>

<details>
<summary><strong>6. Why do large-batch SGD runs pair linear learning-rate scaling ($\eta \to k\eta$) with warmup?</strong></summary>

To prevent early divergence from large initial gradients when $\eta$ is scaled up $k\times$.
</details>

## Summary

- **Mini-Batch SGD:** Unbiased gradient estimates with variance $\sigma^2/B$ converge to an $O(\eta\sigma^2/(\mu B))$ noise ball unless $\eta_t$ decays.
- **Momentum:** Smooths noisy oscillations and amplifies consistent directions by $\frac{1}{1-\beta}$.
- **Adaptive Methods:** RMSProp and Adam normalise per-coordinate step sizes via $\sqrt{\hat{v}_t}$; AdamW decouples weight decay for cleaner regularisation.
- **Up Next:** [Non-Convex Landscapes in Deep Learning](../07-non-convex-landscapes-in-deep-learning/README.md) explores why saddle points, flat minima, and overparameterisation allow SGD to train deep networks reliably.

---

Previous: [Second-Order Methods: Newton and Quasi-Newton](../05-second-order-methods-newton-and-quasi-newton/README.md) · Next: [Non-Convex Landscapes in Deep Learning](../07-non-convex-landscapes-in-deep-learning/README.md) · Track overview: [Track: Optimisation for ML](../README.md)
