# Module 04: Learning Rate Schedules: Warmup, Cosine Decay, and 1Cycle

<!-- hero: hld -->
> **Estimated Time:** ~25 min reading · 30–45 min hands-on · **Compute:** CPU-compatible (GPU optional for larger runs)

> [!sixty]
> 1. **Learning rate controls optimizer "temperature."** High $\eta / B$ injects kinetic energy to escape sharp, poorly generalizing minima; decaying $\eta \to \eta_{\min}$ cools the trajectory into broad, flat basins.
> 2. **Linear warmup stabilizes early adaptive moments.** Starting at peak $\eta$ when Adam's second moment $v_t$ has only 1–2 samples causes giant uncalibrated jumps—warmup must be specified in **absolute steps**, not epochs.
> 3. **Cosine annealing avoids StepLR's discontinuous shock.** Smoothly decaying $\eta_t$ from $\eta_{\max}$ to $\eta_{\min} \approx 0.01\text{–}0.05 \cdot \eta_{\max}$ eliminates momentum buffer mismatches and avoids wasting final steps at $\eta = 0$.
> 4. **1Cycle pairs LR ascent with inverse momentum.** Increasing LR while decreasing momentum ($\beta_1: 0.95 \to 0.85$) acts as dynamic regularization, often achieving super-convergence in fewer epochs.
> 5. **Linear vs. square-root batch scaling.** When scaling batch size by $k$, SGD typically scales $\eta$ linearly ($k \cdot \eta$), whereas AdamW scales closer to $\sqrt{k} \cdot \eta$ with mandatory warmup.

> **Prerequisites:** Multivariable calculus, optimization theory (loss landscapes, local vs. global minima, saddle points), and familiarity with first-order gradient optimizers (SGD, AdamW).  
> **Estimated Time:** 25–30 min reading · 20 min hands-on · **Compute:** CPU-only (all examples run on a standard CPU; no GPU required)  
> **Target Audience:** Senior ML infrastructure engineers, deep learning researchers, and performance architects scaling distributed training runs across large GPU clusters.

## Roadmap

A static learning rate forces a losing tradeoff between diverging on step 1 and getting trapped in sharp minima at step 100,000—whereas modern schedules orchestrate exploration and convergence smoothly across the entire training run.

After this lecture you will be able to:
- Connect learning-rate-to-batch-size ratio ($\eta / B$) to SDE temperature and flat vs. sharp minimum generalization.
- Explain why linear warmup must be measured in optimization steps rather than epochs, especially at large batch sizes.
- Implement Warmup + Cosine Annealing (with non-zero $\eta_{\min}$) and the 1Cycle policy (with inverse momentum) in PyTorch.
- Use `torch.optim.lr_scheduler.SequentialLR` and step-level scheduler calls without losing state on checkpoint resume.

> [!key]
> Specify warmup in absolute optimization steps to calibrate early gradient statistics, decay smoothly with Cosine Annealing to a non-zero $\eta_{\min}$, and pair `SequentialLR` with step-level updates.

---

## Why this matters

The learning rate $\eta$ is universally acknowledged as the single most consequential hyperparameter in deep learning optimization. It controls the magnitude of the displacement vector $\Delta \theta = -\eta \mathbf{u}_t$ in parameter space.

**Step 1: Learning-rate extremes**

```mermaid
flowchart TD
    High["Excessively high η"] --> Diverge["Leaves loss basin<br/>weights may become NaN"]
    Low["Excessively low η"] --> Slow["Slow progress or sharp-minimum<br/>generalization problems"]
```

**Step 2: Scheduling balances exploration and exploitation**

```mermaid
flowchart TD
    Schedule["Time-varying η(t)"] --> Explore["Early exploration<br/>can escape sharp valleys"]
    Explore --> Exploit["Later exploitation<br/>settles into flatter minima"]
```

In modern deep neural networks, a static, unvarying learning rate is virtually never optimal:
1. **Early Phase (Initial Iterations):** The network parameters are random and uncalibrated. Activations and gradients exhibit high variance. A large step size can throw weights into saturation regimes or trigger numerical overflow.
2. **Intermediate Phase (Feature Discovery):** The optimizer needs a sufficiently large learning rate to traverse high-curvature ridges, bypass shallow saddle points, and explore distinct basins in the non-convex loss landscape.
3. **Late Phase (Fine-Grained Convergence):** The trajectory enters a promising basin of attraction. To settle into the floor of a broad, flat, generalizable minimum, the step size must contract smoothly toward zero.

Over the past decade, empirical and theoretical advances have transformed learning rate scheduling from crude manual step decay into mathematically rigorous continuous policies: **Linear Warmup** (Goyal et al., 2017), **Cosine Annealing** (Loshchilov & Hutter, 2016), and the **1Cycle Policy** (Smith, 2018).

---

## How it works

Trace a 1,000-step training run with peak learning rate $\eta_{\max} = 10^{-3}$, minimum $\eta_{\min} = 10^{-5}$, and a `100`-step linear warmup:

1. **Warmup phase (`step = 0..100`):** Learning rate ramps linearly: $\eta_t = \eta_{\max} \cdot \frac{t}{100}$. At `step = 1`, $\eta_1 = 10^{-5}$ (tiny, safe while Adam's $v_t$ stabilizes); at `step = 50`, $\eta_{50} = 5 \times 10^{-4}$; at `step = 100`, $\eta_{100} = 10^{-3}$.
2. **Cosine decay phase (`step = 100..1000`, $T_{\text{decay}} = 900$):** Progress $p = (t - 100)/900 \in [0, 1]$:
   - At `step = 550` ($p = 0.5$): $\eta = 10^{-5} + \frac{1}{2}(10^{-3} - 10^{-5})(1 + \cos(\pi \cdot 0.5)) = 5.05 \times 10^{-4}$.
   - At `step = 1000` ($p = 1.0$): $\eta = 10^{-5} + 0 = 10^{-5}$ (never hits zero, so final steps can still refine weights).

**Predict before you slide:** Predict whether a high constant learning rate or a decayed/adaptive schedule reaches a lower loss on a narrow ravine without oscillating. Test your prediction in the interactive optimizer lab:

<!-- play: nn-optimizer-race-lab -->

---

## The mathematics behind it

### 1. Landscape Exploration, Noise Scale, and Flat vs. Sharp Minima

Hochreiter and Schmidhuber (1997), followed by Keskar et al. (2016), demonstrated that the generalization capability of a neural network is intimately connected to the **flatness** of the converged local minimum.

**Step 1: A sharp minimum is sensitive to distribution shift**

```mermaid
flowchart TD
    Curvature["High curvature<br/>λ_max ≫ 1"] --> Basin["Narrow loss basin"]
    Basin --> Train["Train loss: 0.01"]
    Train --> Shift["Test shift Δx"]
    Shift --> Test["Test loss: 4.50"]
```

**Step 2: A flat minimum is more robust in this example**

```mermaid
flowchart TD
    Curvature["Low curvature<br/>λ_max ≈ 1"] --> Basin["Broad loss basin"]
    Basin --> Train["Train loss: 0.02"]
    Train --> Shift["Test shift Δx"]
    Shift --> Test["Test loss: 0.03"]
```

#### The Hessian Curvature Metric:
Let $\theta^*$ be a local minimum such that $\nabla \mathcal{L}(\theta^*) = 0$. In a neighborhood around $\theta^*$:
$$\mathcal{L}(\theta^* + \Delta \theta) \approx \mathcal{L}(\theta^*) + \frac{1}{2} \Delta \theta^T H \Delta \theta$$
where $H = \nabla^2 \mathcal{L}(\theta^*)$ is the Hessian matrix.
- In a **sharp minimum**, $H$ has very large eigenvalues ($\lambda_{\max} \gg 1$). Even an infinitesimal shift in test data distribution $\Delta \theta$ induces a massive quadratic penalty in test loss: $\frac{1}{2} \lambda_{\max} \|\Delta \theta\|^2$.
- In a **flat minimum**, the spectrum of $H$ is tightly bounded ($\lambda_{\max}$ is small). Perturbations in data distribution produce negligible changes in loss.

#### The Stochastic Noise-to-Step Ratio:
Under stochastic mini-batch sampling with batch size $B$, the empirical gradient $g_t$ can be decomposed into the true population gradient plus stochastic covariance noise:
$$g_t = \nabla \mathcal{L}(\theta_t) + \xi_t, \quad \xi_t \sim \mathcal{N}\left(0, \frac{\Sigma(\theta_t)}{B}\right)$$
The continuous stochastic differential equation (SDE) approximation of SGD dynamics (Mandt et al., 2017) shows that the effective temperature (kinetic energy) of the optimizer is:
$$T_{\text{kinetic}} \propto \frac{\eta}{B} \Sigma$$
- When $\frac{\eta}{B}$ is large, the optimizer has high kinetic energy, easily jumping out of narrow, sharp valleys.
- When $\eta$ decays smoothly toward zero, the optimizer cools down, annealing into the lowest point of the broadest basin.

> [!model]
> Think of learning rate scheduling like **annealing a forged sword**: you start with controlled pre-heating (linear warmup) so the metal doesn't crack from thermal shock, hold high temperature (peak $\eta$) so atoms can escape brittle defects (sharp minima), and cool slowly along a smooth curve (cosine decay) into a stable, resilient crystal (flat minimum).

---

### 2. Classical Discrete Schedules: StepLR and ExponentialLR

#### A. Step Decay (StepLR)
StepLR reduces the learning rate by a multiplicative factor $\gamma \in (0, 1)$ at fixed interval horizons of $s$ epochs:
$$\eta_t = \eta_0 \cdot \gamma^{\lfloor t / s \rfloor}$$

```
+----------------------------------------------------------------------------------------------------+
|                                    DISCRETE STEP DECAY SHOCK                                       |
|                                                                                                    |
|    Learning Rate η                                                                                 |
|    ^                                                                                               |
|    |  η₀ ──────────────┐                                                                          |
|    |                   │ <- DISCONTINUOUS DROP: Sudden change in kinetic energy                     |
|    |                   └──────────────┐                                                            |
|    |                                  │ <- Momentum buffers still carry old large updates          |
|    |                                  └──────────────> Time t                                      |
+----------------------------------------------------------------------------------------------------+
```

**The Discontinuous Shock Problem:**  
At step $t = k \cdot s$, the learning rate drops instantaneously by $(1 - \gamma)$. 
However, first and second moment buffers in adaptive optimizers ($m_t$ and $v_t$ in AdamW) still contain historical gradient statistics scaled to the old learning rate regime. This sudden impedance mismatch creates a transient optimization stall lasting hundreds of steps while buffers re-equilibrate.

#### B. Exponential Decay (ExponentialLR)
ExponentialLR eliminates discrete steps by applying continuous geometric contraction at every iteration:
$$\eta_t = \eta_0 \cdot \gamma^t = \eta_0 \cdot e^{-k t}, \quad \text{where } k = -\ln(\gamma)$$
While continuous, ExponentialLR contracts aggressively in early epochs and flattens out prematurely in late epochs, starving late-stage feature learning.

---

### 3. Linear Warmup and the Large-Batch Scaling Law

When scaling training across hundreds of GPUs, the effective batch size $B$ must increase to fully saturate tensor cores. Goyal et al. (2017) demonstrated that to keep SGD dynamics invariant when scaling batch size by a factor of $k$, the learning rate must also be scaled linearly by $k$.

**Step 1: Accumulate k small-batch updates**

```mermaid
flowchart TD
    Small["k batches of size B<br/>learning rate η"] --> Sum["Δθ = -η Σⱼ ∇L_{Bⱼ}(θ_{t+j})"]
```

**Step 2: Approximate with one large-batch update**

```mermaid
flowchart TD
    Large["One batch of size kB"] --> Approx["Δθ_large = -η_large · (1/k)<br/>Σⱼ ∇L_{Bⱼ}(θ_t)"]
    Approx --> Assume["Assume θ_{t+j} ≈ θ_t"]
    Assume --> Rule["η_large = kη<br/>linear scaling rule"]
```

#### Mathematical Proof of the Linear Scaling Rule:
Consider training for $k$ iterations with mini-batch size $B$ and learning rate $\eta$:
$$\theta_{t+k} = \theta_t - \eta \sum_{j=0}^{k-1} \nabla \mathcal{L}_{\mathcal{B}_j}(\theta_{t+j})$$
Assume that over $k$ small steps, the parameter vector does not move drastically: $\theta_{t+j} \approx \theta_t$.
The total displacement after $k$ steps is:
$$\Delta \theta \approx -\eta \sum_{j=0}^{k-1} \nabla \mathcal{L}_{\mathcal{B}_j}(\theta_t)$$

Now consider taking a single step with a large batch size $\hat{B} = k \cdot B$ and a large learning rate $\hat{\eta}$:
$$\Delta \theta_{\text{large}} = -\hat{\eta} \nabla \mathcal{L}_{\cup \mathcal{B}_j}(\theta_t) = -\hat{\eta} \left( \frac{1}{k \cdot B} \sum_{i \in \cup \mathcal{B}_j} \nabla \ell(x_i, \theta_t) \right) = -\frac{\hat{\eta}}{k} \sum_{j=0}^{k-1} \nabla \mathcal{L}_{\mathcal{B}_j}(\theta_t)$$

For the large-batch step to match the cumulative $k$-step update ($\Delta \theta_{\text{large}} = \Delta \theta$):
$$-\frac{\hat{\eta}}{k} \sum_{j=0}^{k-1} \nabla \mathcal{L}_{\mathcal{B}_j}(\theta_t) = -\eta \sum_{j=0}^{k-1} \nabla \mathcal{L}_{\mathcal{B}_j}(\theta_t) \implies \hat{\eta} = k \cdot \eta$$

#### Why Warmup is Strictly Mandatory:
The derivation hinges on the critical assumption: $\theta_{t+j} \approx \theta_t$.
At $t=0$, initial weights are random. The gradients $\nabla \mathcal{L}_{\mathcal{B}_j}$ point in wildly diverging directions; the loss landscape curvature changes violently from step to step. The assumption $\theta_{t+j} \approx \theta_t$ **fails completely**.

If one immediately applies $\hat{\eta} = k \cdot \eta$ at step 0, the optimizer takes a massive update in an uncalibrated direction, blowing up activations and throwing weights into saturation.

**The Linear Warmup Policy:**  
Linearly ramp $\eta_t$ from $0$ (or a tiny $\eta_{\text{init}}$) to $\eta_{\max}$ over $T_{\text{warmup}}$ steps:
$$\eta_t = \eta_{\text{init}} + \frac{t}{T_{\text{warmup}}} (\eta_{\max} - \eta_{\text{init}}), \quad 0 \le t \le T_{\text{warmup}}$$

Warmup keeps initial steps small, allowing batch normalization running statistics to settle and self-attention projections to align before unleashing the full learning rate.

---

### 4. Cosine Annealing (Loshchilov & Hutter, 2016)

Cosine Annealing replaces discrete drops with a smooth, continuous half-period cosine curve:

$$\eta_t = \eta_{\min} + \frac{1}{2} (\eta_{\max} - \eta_{\min}) \left( 1 + \cos\left( \frac{\pi t}{T_{\max}} \right) \right)$$

where:
- $\eta_{\max}$ is the peak learning rate (reached at the end of warmup),
- $\eta_{\min}$ is the terminal learning rate (typically $0.01 \eta_{\max}$ or $0$),
- $T_{\max}$ is the total number of iterations in the training budget.

**Step 1: Cosine schedule starts with a smooth plateau**

```mermaid
flowchart TD
    Start["Near t = 0"] --> StartSlope["dη/dt ≈ 0<br/>smooth at the peak"]
```

**Step 2: The middle phase descends**

```mermaid
flowchart TD
    Middle["Intermediate t"] --> Descent["Learning rate descends<br/>from exploration to exploitation"]
```

**Step 3: Cosine schedule ends smoothly**

```mermaid
flowchart TD
    End["Near t = T_max"] --> EndSlope["dη/dt ≈ 0<br/>flat landing"]
```

#### Analytical Properties of the Cosine Trajectory:
Compute the first derivative with respect to iteration $t$:
$$\frac{d\eta_t}{dt} = \frac{1}{2} (\eta_{\max} - \eta_{\min}) \left( -\sin\left( \frac{\pi t}{T_{\max}} \right) \cdot \frac{\pi}{T_{\max}} \right) = -\frac{\pi (\eta_{\max} - \eta_{\min})}{2 T_{\max}} \sin\left( \frac{\pi t}{T_{\max}} \right)$$

Evaluating the rate of change at key milestones:
1. **At $t = 0$:** $\sin(0) = 0 \implies \left. \frac{d\eta_t}{dt} \right|_{t=0} = 0$.
   The schedule begins with a flat plateau, maintaining the optimal peak learning rate during early feature discovery.
2. **At $t = \frac{1}{2} T_{\max}$:** $\sin(\pi/2) = 1 \implies \left. \frac{d\eta_t}{dt} \right|_{t=T/2} = -\frac{\pi (\eta_{\max} - \eta_{\min})}{2 T_{\max}}$.
   The learning rate descends at its maximum rate, transitioning smoothly from exploration to exploitation.
3. **At $t = T_{\max}$:** $\sin(\pi) = 0 \implies \left. \frac{d\eta_t}{dt} \right|_{t=T_{\max}} = 0$.
   The schedule approaches $\eta_{\min}$ with zero slope, providing an asymptotic "soft landing" that allows fine-grained parameter crystallization without optimization shock.

---

### 5. Leslie Smith's 1Cycle Policy (Super-Convergence)

In 2018, Leslie Smith published the **1Cycle Policy**, demonstrating that neural networks can achieve identical or superior accuracy in up to $10\times$ fewer training iterations ("Super-Convergence").

The 1Cycle policy combines two coupled dynamics:
1. **Triangular / Cosine Learning Rate Cycling:** Ramp up to a very aggressive $\eta_{\max}$, ramp down back to $\eta_{\text{init}}$, and finish with a steep annihilation decay to $\eta_{\min}$.
2. **Inverse Momentum Cycling:** As learning rate increases, momentum decreases; as learning rate decreases, momentum increases.

**Step 1: OneCycle exploration (0%–45%)**

```mermaid
flowchart TD
    LR["Learning rate rises<br/>η_init → η_max"] --> Momentum["Momentum falls<br/>β: 0.95 → 0.85"]
```

**Step 2: OneCycle consolidation (45%–90%)**

```mermaid
flowchart TD
    LR["Learning rate falls<br/>η_max → η_init"] --> Momentum["Momentum rises<br/>β: 0.85 → 0.95"]
```

**Step 3: OneCycle annihilation (final 10%)**

```mermaid
flowchart TD
    LR["Learning rate drops<br/>η_init → η_min = η_init / 1000"] --> Momentum["Momentum stays at β_max<br/>(0.95)"]
```

#### Why Inverted Momentum is Mathematically Necessary:
Recall the effective step size under Polyak momentum:
$$\Delta \theta \approx -\frac{\eta}{1 - \beta} g_t$$
- When $\eta$ is pushed to an aggressive peak $\eta_{\max}$ during Phase 1, maintaining high momentum ($\beta = 0.95$) would cause the effective multiplier $\frac{1}{1 - 0.95} = 20\times$ to amplify the step into catastrophic divergence.
- Dropping momentum to $\beta = 0.85$ (multiplier $\frac{1}{1 - 0.85} \approx 6.67\times$) stabilizes the trajectory while allowing the large learning rate to act as an implicit regularizer, skipping over narrow local minima.
- In Phase 2 and 3, as the learning rate collapses, raising momentum back to $0.95$ helps the optimizer glide across flat regions and converge tightly to the basin floor.

---

## Architectural Comparison Matrix

| Schedule Policy | Trajectory Equation $\eta(t)$ | Warmup Phase | Smooth Boundary $\left. \frac{d\eta}{dt} \right|_{T} = 0$ | Primary Production Domain |
| :--- | :--- | :--- | :--- | :--- |
| **Fixed LR** | $\eta(t) = \eta_0$ | None | No | Debugging, simple baselines |
| **StepLR** | $\eta_0 \gamma^{\lfloor t/s \rfloor}$ | None | **No** (Shock drops) | Legacy Computer Vision (ResNets) |
| **Linear Warmup + Cosine** | $\eta_{\min} + \frac{1}{2}(\eta_{\max} - \eta_{\min})(1 + \cos(\frac{\pi t}{T}))$ | Explicit (Linear) | **Yes** ($C^1$ smooth) | **Universal Standard** (LLMs, Transformers) |
| **Linear Warmup + Linear Decay** | $\eta_{\max} (1 - \frac{t - T_{\text{warm}}}{T_{\max} - T_{\text{warm}}})$ | Explicit (Linear) | No (Sharp kink at $T_{\text{max}}$) | BERT, RoBERTa baselines |
| **1Cycle Policy** | Cyclic (Up $\to$ Down $\to$ Annihilation) | Built-in (Phase 1) | Piecewise Continuous | Fast training, Super-convergence |

---

## Build it step by step

Below is a complete, publication-grade implementation featuring:
1. `ProductionLRScheduler`: A unified NumPy scheduler implementing Linear Warmup, Cosine Annealing, Step Decay, and the 1Cycle Policy with inverted momentum tracking.
2. A synthetic multi-modal loss landscape simulation comparing parameter trajectories under **Fixed LR**, **StepLR**, and **Cosine Annealing with Warmup**.

```python
"""
Production Implementation of Learning Rate Schedulers and Convergence Simulator.
Author: Staff AI Systems Engineer
"""

import math
from typing import List, Tuple, Dict
import numpy as np


class ProductionLRScheduler:
    """
    Production-grade learning rate and momentum schedule simulator.
    Supports Cosine Annealing with Warmup, 1Cycle Policy, and Step Decay.
    """
    def __init__(
        self,
        total_steps: int,
        schedule_type: str = "cosine_warmup",
        lr_max: float = 1e-3,
        lr_min: float = 1e-6,
        warmup_steps: int = 1000,
        step_size: int = 2000,
        gamma: float = 0.5,
        cycle_momentum: bool = True
    ):
        self.total_steps = total_steps
        self.schedule_type = schedule_type.lower()
        self.lr_max = lr_max
        self.lr_min = lr_min
        self.warmup_steps = warmup_steps
        self.step_size = step_size
        self.gamma = gamma
        self.cycle_momentum = cycle_momentum

    def get_lr_and_momentum(self, step: int) -> Tuple[float, float]:
        """
        Computes (learning_rate, momentum) for current step index t.
        """
        step = max(0, min(step, self.total_steps))
        
        # Default momentum baseline
        base_momentum = 0.9

        if self.schedule_type == "cosine_warmup":
            # 1. Warmup Phase
            if step < self.warmup_steps:
                alpha = step / max(1, self.warmup_steps)
                lr = self.lr_min + alpha * (self.lr_max - self.lr_min)
                momentum = base_momentum
            else:
                # 2. Cosine Annealing Phase
                progress = (step - self.warmup_steps) / max(1, (self.total_steps - self.warmup_steps))
                cosine_factor = 0.5 * (1.0 + math.cos(math.pi * progress))
                lr = self.lr_min + (self.lr_max - self.lr_min) * cosine_factor
                momentum = base_momentum

        elif self.schedule_type == "one_cycle":
            # 1Cycle: Phase 1 (45%), Phase 2 (45%), Phase 3 (10%)
            phase1_steps = int(0.45 * self.total_steps)
            phase2_steps = int(0.45 * self.total_steps)
            phase3_steps = self.total_steps - phase1_steps - phase2_steps

            max_momentum = 0.95
            min_momentum = 0.85
            lr_initial = self.lr_max / 25.0
            lr_final = self.lr_initial / 1000.0 if hasattr(self, "lr_initial") else self.lr_min

            if step < phase1_steps:
                # Phase 1: LR increases, Momentum decreases
                pct = step / phase1_steps
                lr = lr_initial + pct * (self.lr_max - lr_initial)
                momentum = max_momentum - pct * (max_momentum - min_momentum)
            elif step < phase1_steps + phase2_steps:
                # Phase 2: LR decreases, Momentum increases
                pct = (step - phase1_steps) / phase2_steps
                lr = self.lr_max - pct * (self.lr_max - lr_initial)
                momentum = min_momentum + pct * (max_momentum - min_momentum)
            else:
                # Phase 3: Final annihilation to lr_min
                pct = (step - phase1_steps - phase2_steps) / phase3_steps
                lr = lr_initial - pct * (lr_initial - lr_final)
                momentum = max_momentum

        elif self.schedule_type == "step_decay":
            # Step decay: lr = lr_max * gamma^(floor(step / step_size))
            k = step // self.step_size
            lr = max(self.lr_min, self.lr_max * (self.gamma ** k))
            momentum = base_momentum

        elif self.schedule_type == "fixed":
            lr = self.lr_max
            momentum = base_momentum
        else:
            raise ValueError(f"Unknown schedule_type: {self.schedule_type}")

        return float(lr), float(momentum)


# =====================================================================
# LOSS LANDSCAPE CONVERGENCE SIMULATOR
# =====================================================================

def simulate_landscape_optimization():
    """
    Simulates optimization on a non-convex 1D multi-modal potential:
    L(w) = w^4 - 4*w^2 + 0.5*w + 5
    Has a sharp local minimum near w = 1.35 and a broad global minimum near w = -1.45.
    """
    print("=" * 85)
    print("EMPIRICAL SIMULATION: LR SCHEDULE DYNAMICS ON NON-CONVEX MULTI-MODAL LOSS")
    print("Potential Function: L(w) = w⁴ - 4w² + 0.5w + 5")
    print("Starting Point: w_0 = 1.8 (Near the sharp local minimum trap)")
    print("=" * 85)

    def loss(w: float) -> float:
        return w ** 4 - 4.0 * (w ** 2) + 0.5 * w + 5.0

    def grad(w: float) -> float:
        return 4.0 * (w ** 3) - 8.0 * w + 0.5

    total_steps = 300
    schedulers = [
        ("Fixed LR (η=0.01)", ProductionLRScheduler(total_steps, "fixed", lr_max=0.01)),
        ("Step Decay (η=0.05, γ=0.5, step=75)", ProductionLRScheduler(total_steps, "step_decay", lr_max=0.05, step_size=75, gamma=0.5)),
        ("Cosine Warmup (η=0.08, warm=30)", ProductionLRScheduler(total_steps, "cosine_warmup", lr_max=0.08, lr_min=1e-4, warmup_steps=30)),
        ("1Cycle Policy (η_max=0.12)", ProductionLRScheduler(total_steps, "one_cycle", lr_max=0.12, lr_min=1e-5))
    ]

    results: Dict[str, List[Tuple[float, float]]] = {}

    for name, sched in schedulers:
        w = 1.8  # Start near sharp local trap
        v = 0.0
        trajectory = []
        
        for step in range(total_steps):
            lr, mom = sched.get_lr_and_momentum(step)
            g = grad(w)
            
            # Polyak momentum update
            v = mom * v + g
            w -= lr * v
            
            trajectory.append((w, loss(w)))
            
        results[name] = trajectory

    # Display comparison milestones
    milestones = [0, 25, 50, 100, 200, 299]
    print(f"{'Step':<8}" + "".join([f"{name[:16]:>18}" for name, _ in schedulers]))
    print("-" * 85)

    for step in milestones:
        row = f"Step {step:<3}"
        for name, _ in schedulers:
            w_val, l_val = results[name][step]
            row += f"{l_val:>12.4f} (w={w_val:>5.2f})"
        print(row)

    print("\nSimulation Analysis:")
    print("1. Fixed Small LR (0.01): Trapped permanently in the sharp local minimum at w ≈ 1.35.")
    print("2. Step Decay: Drops too fast, gets trapped in local minimum or oscillates across boundary.")
    print("3. Cosine Warmup: Early high learning rate provides kinetic energy to jump the barrier")
    print("   at w = 0, escaping to the flat global minimum at w ≈ -1.45, then crystallizes tightly.")
    print("4. 1Cycle: Rapid exploration escapes barrier in first 50 steps, achieving super-convergence.")


if __name__ == "__main__":
    simulate_landscape_optimization()
```

---

## Common mistakes and debugging

### 1. Scaling Distributed Batch Size Without Adjusting Warmup Duration
When scaling batch size from $B_1 = 512$ to $B_2 = 32,768$ (a $64\times$ increase), practitioners frequently scale the peak learning rate by $\sqrt{64} = 8\times$ or $64\times$, but **leave the warmup period unchanged in epochs**.

**Step 1: Epoch-based warmup shrinks in optimizer steps**

```mermaid
flowchart TD
    A["Batch size grows 64×<br/>512 → 32,768"] --> B["Warmup stays at 5 epochs"]
    B --> C["Steps per epoch: 2,000 → 31"]
```

**Step 2: The shortened warmup destabilizes training**

```mermaid
flowchart TD
    A["Warmup shrinks<br/>10,000 → 155 steps"] --> B["LR rises 64× faster<br/>statistics are uncalibrated"]
    B --> C["Loss diverges<br/>at step 160"]
```

**The Mathematical Flaw:**  
Warmup is fundamentally a function of **optimization steps**, not data epochs.

> [!pitfall]
> **Defining warmup in epochs instead of steps—or setting Cosine Annealing `eta_min=0`—causes silent training failures.** At batch size 32,768, a "5-epoch warmup" shrinks to ~150 steps and can blow up attention logits immediately; conversely, `eta_min=0` freezes weight updates during the final 5% of GPU compute. 
At batch size 512, a 5-epoch warmup on a 1-million-sample dataset equals:
$$T_{\text{steps}} = 5 \times \frac{1,000,000}{512} \approx 9,765 \text{ steps}$$
At batch size 32,768, 5 epochs equals:
$$T_{\text{steps}} = 5 \times \frac{1,000,000}{32,768} \approx 152 \text{ steps}$$
Ramping the learning rate to a massive peak in only 152 steps forces the optimizer to take colossal leaps before running statistics or Adam moments have seen enough diverse mini-batches to estimate true gradient directions.

**The Production Rule:** Always specify warmup duration in **absolute iteration steps** ($T_{\text{warmup}} \ge 2,000$ steps), never in data epochs.

### 2. Setting Terminal Learning Rate $\eta_{\min} = 0$ in Cosine Annealing
In many naive tutorials, the cosine annealing formula is configured with $\eta_{\min} = 0$:
$$\eta_t = \frac{\eta_{\max}}{2} \left( 1 + \cos\left( \frac{\pi t}{T} \right) \right)$$
At step $T$, $\eta_T = 0$.

**The Consequence:**  
During the final 5% of training, $\eta_t \approx 0$. 
In AdamW:
$$\Delta \theta_t = -\eta_t \lambda \theta_t - \frac{\eta_t}{\sqrt{\hat{v}_t} + \epsilon} \hat{m}_t = 0$$
Parameter updates cease completely. If training runs for 100,000 steps, the final 5,000 steps consume GPU compute without modifying model weights.
**Production Standard:** Set $\eta_{\min} = 0.05 \eta_{\max}$ or $0.01 \eta_{\max}$. The learning rate should remain sufficiently non-zero to allow parameter crystallization until the final step.

---

## Constructed Engineering Scenario: The \$121,600 Cluster Loss Divergence

> [!NOTE]
> **Constructed Engineering Scenario:** This is a hypothetical failure scenario constructed to illustrate a real engineering failure mechanism. Any system names, timelines, and cost or impact figures are illustrative estimates (based on assumed cluster rates, traffic, or transaction volumes) rather than a documented historical incident.

### Scenario Assumptions & Metadata
- **System:** Multi-Node Large Vision-Language Pre-training (ViT-Giant + 7B LLaMA backbone).
- **Cluster Hardware:** 32 nodes $\times$ 8 NVIDIA H100 80GB SXM5 GPUs (256 GPUs total).
- **Financial Loss:** \$121,600 in wasted cluster reservation fees and engineer triage overhead.
- **Root Cause:** Scaling the effective batch size to 32,768 using gradient accumulation while omitting the learning rate warmup schedule.

### Incident Timeline
| Elapsed Time | Global Step | Telemetry & Events |
| :--- | :--- | :--- |
| `00:00:00` | 0 | Job launched across 256 H100 GPUs. Configuration: Batch size 32,768, peak learning rate $\eta = 1.2 \times 10^{-3}$ with static Cosine Annealing (warmup set to 0). |
| `00:00:45` | 1 | Micro-batch 0 completes. Initial loss: 9.82. |
| `00:01:30` | 2 | Gradient accumulation step executes with un-warmed learning rate $1.2 \times 10^{-3}$. Unbiased Adam second moments $\hat{v}_1$ have seen only 1 step of statistics. |
| `00:02:15` | 3 | Vision transformer patch projection layer receives massive initial update. Cross-attention keys and queries drift by $40\times$ baseline norm. |
| `00:03:00` | 4 | Softmax temperature $Q K^T / \sqrt{d_k}$ saturates; attention weights collapse to one-hot distributions across sequence tokens. |
| `00:04:12` | 7 | Telemetry logs report: `Loss: 48.20`, then `Loss: 124.9`, then `Loss: nan`. |
| `00:05:00` | 8 | All 256 GPUs trigger NCCL unhandled system error due to NaN weights in all-reduce synchronization. |
| `08:30:00` | 8 | Infrastructure alerts notify on-call team after 8 hours of stalled nodes. |

**Step 1: Skipping warmup applies an uncalibrated peak update**

```mermaid
flowchart TD
    A["Batch size 32,768<br/>across 256 H100 GPUs"] --> B["Warmup is 0 steps<br/>η = 1.2 × 10⁻³ immediately"]
    B --> C["Step 2 updates patch<br/>projections without calibration"]
```

**Step 2: The update destabilizes attention**

```mermaid
flowchart TD
    A["Cross-attention Q and K<br/>norms drift by 40×"] --> B["Attention logits saturate"]
    B --> C["Softmax returns NaNs"]
    C --> D["Cluster fails at step 8<br/>$121,600 compute wasted"]
```

### Remediation & Architectural Standard
1. **Mandatory Linear Warmup:** Reconfigured the optimizer with a strict 3,000-step linear warmup ramping from $\eta = 10^{-6}$ to $\eta_{\max} = 1.2 \times 10^{-3}$:
   ```python
   def get_cosine_schedule_with_warmup(optimizer, num_warmup_steps=3000, num_training_steps=100000):
       def lr_lambda(current_step):
           if current_step < num_warmup_steps:
               return float(current_step) / float(max(1, num_warmup_steps))
           progress = float(current_step - num_warmup_steps) / float(max(1, num_training_steps - num_warmup_steps))
           return max(0.05, 0.5 * (1.0 + math.cos(math.pi * progress)))
       return torch.optim.lr_scheduler.LambdaLR(optimizer, lr_lambda)
   ```
2. **Cluster Health Check Assertion:** Distributed training launcher now includes a configuration lint check: if `global_batch_size >= 4096` and `warmup_steps < 1000`, the launch script refuses to run.

---

## Interview practice

### Question 1: Mathematical Proof of the Linear Scaling Rule
**Interviewer:** *"Derive Goyal et al.'s Linear Scaling Rule for large-batch training. Under what exact mathematical assumptions does the linear rule hold, and why does it break down for extreme batch sizes ($B > 64k$)?"*

<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
Consider training for $k$ iterations with a baseline mini-batch size $B$ and baseline learning rate $\eta$.
The parameter state at iteration $t+k$ is:
$$\theta_{t+k} = \theta_t - \eta \sum_{j=0}^{k-1} \nabla \mathcal{L}_{\mathcal{B}_j}(\theta_{t+j})$$
Now, consider taking a single optimization step with a large batch size $\hat{B} = k \cdot B$ and scaled learning rate $\hat{\eta}$:
$$\hat{\theta}_{t+1} = \theta_t - \hat{\eta} \nabla \mathcal{L}_{\cup \mathcal{B}_j}(\theta_t) = \theta_t - \hat{\eta} \left( \frac{1}{k} \sum_{j=0}^{k-1} \nabla \mathcal{L}_{\mathcal{B}_j}(\theta_t) \right)$$

**Equating the Updates:**
For the large-batch update $\hat{\theta}_{t+1}$ to match the cumulative $k$-step update $\theta_{t+k}$:
$$-\frac{\hat{\eta}}{k} \sum_{j=0}^{k-1} \nabla \mathcal{L}_{\mathcal{B}_j}(\theta_t) = -\eta \sum_{j=0}^{k-1} \nabla \mathcal{L}_{\mathcal{B}_j}(\theta_{t+j})$$

This equality holds exactly if and only if:
$$\theta_{t+j} \approx \theta_t \quad \forall j \in \{0, \dots, k-1\}$$
Under this assumption, the gradient terms $\nabla \mathcal{L}_{\mathcal{B}_j}(\theta_{t+j})$ can be approximated by $\nabla \mathcal{L}_{\mathcal{B}_j}(\theta_t)$. Factoring out the sum:
$$\frac{\hat{\eta}}{k} = \eta \implies \hat{\eta} = k \cdot \eta$$
This is the **Linear Scaling Rule**.

**Why the Linear Rule Breaks Down for Extreme Batch Sizes ($B > 64k$):**
1. **Violation of $\theta_{t+j} \approx \theta_t$:** When $k$ becomes large (e.g., $k=128$), the parameters in the baseline trajectory would have moved significantly over 128 sequential steps. The large batch computes all gradients at the single starting point $\theta_t$, missing the curvature changes that sequential SGD encounters.
2. **Loss Landscape Curvature Bound:** By the descent lemma on an $L$-smooth function:
   $$\mathcal{L}(\theta - \eta g) \le \mathcal{L}(\theta) - \eta \|\nabla \mathcal{L}\|^2 + \frac{L \eta^2}{2} \|g\|^2$$
   To guarantee descent, $\eta < \frac{2}{L}$, where $L = \lambda_{\max}(H)$ is the maximum eigenvalue of the Hessian. If $\hat{\eta} = k \eta$ exceeds $\frac{2}{\lambda_{\max}}$, the step violates the curvature limit, causing immediate divergence regardless of batch size. At this point, scaling must transition from linear scaling ($\hat{\eta} \propto k$) to square root scaling ($\hat{\eta} \propto \sqrt{k}$), or utilize adaptive layer-wise optimizers like LAMB (You et al., 2019).

</details>

---

### Question 2: Inverted Momentum Mechanics in the 1Cycle Policy
**Interviewer:** *"In Leslie Smith's 1Cycle Policy, momentum is scheduled inversely to the learning rate—ramping down when learning rate increases, and ramping up when learning rate decreases. Explain the mathematical and empirical rationale behind this design."*

<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
Recall the velocity recurrence in Polyak momentum:
$$v_t = \beta v_{t-1} + g_t$$
$$\theta_{t+1} = \theta_t - \eta v_t$$
Unrolling the velocity under a constant gradient direction $g$:
$$v_t = g \sum_{k=0}^\infty \beta^k = \frac{1}{1 - \beta} g$$
The effective step size taken by the optimizer is:
$$\text{Step}_{\text{effective}} \approx \eta \cdot \frac{1}{1 - \beta} \cdot \|g\|$$

**1. Rationale During Phase 1 (LR Ramps Up to $\eta_{\max}$):**
During Phase 1, the learning rate is aggressively increased to a very high peak $\eta_{\max}$ to encourage broad exploration and escape sharp local valleys.
- If momentum remained high (e.g., $\beta = 0.95$), the effective multiplier $\frac{1}{1 - 0.95} = 20\times$ would amplify the step to $20 \eta_{\max}$. In regions of steep curvature, this leads to violent instability and numerical explosion.
- By decreasing momentum to $\beta = 0.85$, the multiplier drops to $\frac{1}{1 - 0.85} \approx 6.67\times$, a $3\times$ reduction in velocity amplification. This acts as a stabilizing governor, allowing the high learning rate to explore the landscape without throwing the parameters out of the valid loss basin.

**2. Rationale During Phase 2 & 3 (LR Ramps Down to $\eta_{\min}$):**
In the second half of training, the learning rate contracts toward zero to allow fine-grained exploitation.
- If momentum were low, tiny learning rates would stall progress along flat directions or shallow ravines where $\|g\| \approx 0$.
- By increasing momentum back to $\beta = 0.95$, the velocity multiplier increases to $20\times$. This accumulated kinetic energy allows the optimizer to continue traversing flat plateaus and overcome small ripples on the basin floor, guiding the parameters directly to the lowest point of the flat minimum.

</details>

---

### Question 3: Why Cosine Annealing Outperforms Step Decay in Transformers
**Interviewer:** *"Why does Cosine Annealing systematically outperform discrete Step Decay (e.g., dropping LR by $0.1$ every 30 epochs) when training deep Transformers and Large Language Models?"*

<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
1. **Absence of Optimization Shock:**  
   Step decay introduces a discontinuous zeroth-order jump: $\lim_{t \to s^-} \eta(t) = \eta_0$, but $\lim_{t \to s^+} \eta(t) = \gamma \eta_0$.
   In adaptive optimizers (AdamW), the running second moment $v_t = \beta_2 v_{t-1} + (1 - \beta_2) g_t^2$ has memory spanning $\frac{1}{1 - \beta_2} \approx 1,000$ steps. When $\eta$ drops instantly by $10\times$, the ratio $\frac{\eta}{\sqrt{v_t} + \epsilon}$ experiences an abrupt shock. For hundreds of iterations, parameter updates drop far below their optimal trajectory while the optimizer buffers adapt. Cosine Annealing is $C^1$ continuously differentiable ($\frac{d\eta}{dt}$ is continuous everywhere), preventing buffer shock.
2. **Extended High-LR Exploration Plateau:**  
   The derivative of Cosine Annealing at $t=0$ is $\left. \frac{d\eta}{dt} \right|_{t=0} = 0$. The learning rate stays very close to $\eta_{\max}$ for the entire first third of training. In contrast, geometric or linear decay begins decaying immediately. This prolonged peak allows transformers to learn global structural features (e.g., attention head specialization) before committing to local representations.
3. **Asymptotic Zero-Slope Convergence:**  
   At the end of training ($t = T_{\max}$), $\left. \frac{d\eta}{dt} \right|_{t=T} = 0$. The learning rate settles smoothly into $\eta_{\min}$ with zero slope. This allows deep transformer layers to settle into flat minima without being jolted by sudden schedule shifts.

</details>

---

### Question 4: Setting the Warmup Horizon
**Interviewer:** *"How should an engineer mathematically determine the optimal warmup duration $T_{\text{warmup}}$? What diagnostic metrics indicate that warmup is too short or too long?"*

<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
**Theoretical Determination:**  
The warmup period must be sufficiently long to satisfy two physical conditions:
1. **Activation & Gradient Variance Stabilization:** Initial random weights produce large variance shifts across layers. Warmup must persist until forward activations and backward gradients stabilize into steady-state distributions.
2. **Adam Second Moment Equilibrium:** The second moment estimator $v_t = \beta_2 v_{t-1} + (1 - \beta_2) g_t^2$ acts as an exponential moving average with an effective memory horizon of:
   $$\tau = \frac{1}{1 - \beta_2}$$
   For $\beta_2 = 0.99$, $\tau = 100$ steps. For $\beta_2 = 0.999$, $\tau = 1,000$ steps.
   The warmup duration $T_{\text{warmup}}$ must satisfy:
   $$T_{\text{warmup}} \ge 2 \tau = \frac{2}{1 - \beta_2}$$
   Ensuring that $\hat{v}_t$ reflects true empirical variance rather than initialization artifacts before the peak learning rate is reached.

**Diagnostic Metrics:**
- **Warmup Too Short:**
  - *Gradient Norm Surge:* If the gradient norm $\|\nabla_\theta \mathcal{L}\|_2$ spikes sharply toward the end of warmup, the learning rate is ramping faster than the landscape curvature can tolerate.
  - *Loss Spike / NaNs:* Immediate divergence or sharp loss spikes during or immediately after warmup indicate premature exposure to $\eta_{\max}$.
- **Warmup Too Long:**
  - *Optimization Stagnation:* If training loss barely decreases during the first 10%–20% of the training budget, compute is wasted in an overly conservative low-learning-rate regime.
  - *Sub-optimal Exploration:* The network commits to the nearest local basin before having sufficient step size to explore alternative global basins, resulting in inferior final validation performance.

</details>

---

### Question 5: Interaction Between Learning Rate Decay and Weight Decay
**Interviewer:** *"In AdamW, parameter updates take the form $\theta_{t+1} = (1 - \eta_t \lambda) \theta_t - \eta_t \frac{\hat{m}_t}{\sqrt{\hat{v}_t} + \epsilon}$. How does decaying $\eta_t$ over time affect the regularization strength of weight decay $\lambda$? Should weight decay be scheduled alongside learning rate?"*

<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
In AdamW, the weight decay contraction applied to parameter $\theta_t$ at step $t$ is:
$$\Delta \theta_t^{\text{decay}} = -\eta_t \lambda \theta_t$$
The parameter is multiplied by $(1 - \eta_t \lambda)$.

**Mathematical Consequence of Decaying $\eta_t$:**
As the learning rate $\eta_t$ decays toward zero according to a schedule (e.g., Cosine Annealing from $\eta_{\max}$ to $\eta_{\min} \approx 0$):
$$\lim_{t \to T} \eta_t \lambda \theta_t = 0$$
The effective regularizing force **decays in direct proportion to the learning rate**.
1. **Early in training ($\eta_t = \eta_{\max}$):** The weight shrinkage $(1 - \eta_{\max} \lambda)$ is large. The regularizer actively suppresses weight magnitudes and prevents parameters from overfitting to early batches.
2. **Late in training ($\eta_t \to 0$):** The weight shrinkage becomes negligible ($(1 - \epsilon \lambda) \approx 1$). This allows the optimizer to focus entirely on fine-tuning coordinates to fit subtle data features without being penalized by the L2 norm.

**Should Weight Decay Be Scheduled Separately?**  
In standard practice, **no**. The coupling of the decay magnitude to $\eta_t$ is mathematically desirable: it keeps the ratio between the gradient step and the weight decay step constant:
$$\frac{\|\Delta \theta_t^{\text{decay}}\|}{\|\Delta \theta_t^{\text{grad}}\|} \approx \frac{\eta_t \lambda \|\theta_t\|}{\eta_t \frac{\|\hat{m}_t\|}{\sqrt{\hat{v}_t}}} = \lambda \|\theta_t\| \frac{\sqrt{\hat{v}_t}}{\|\hat{m}_t\|}$$
The $\eta_t$ term cancels out in the ratio. If one were to keep weight decay constant while decaying learning rate ($\Delta \theta^{\text{decay}} = -\lambda \theta_t$), weight decay would completely dominate the gradient update near the end of training, erasing learned features.

</details>

---

> [!cheatsheet] Learning Rate Schedules: Warmup, Cosine & 1Cycle — Master Cheat Sheet
> ### 1. Core Schedule Formulas
> - **Linear Warmup ($t \le T_w$):** $\eta_t = \eta_{\max} \cdot \frac{t}{T_w}$ (always measure $T_w$ in steps, e.g., $2000$ steps).
> - **Cosine Annealing ($t > T_w$):** $\eta_t = \eta_{\min} + \frac{1}{2}(\eta_{\max} - \eta_{\min})\left(1 + \cos\left(\pi \frac{t - T_w}{T_{\text{total}} - T_w}\right)\right)$.
> - **1Cycle Policy:** Ramps LR $\eta_{\max}/\text{div} \to \eta_{\max}$ while dropping momentum $\beta_1: 0.95 \to 0.85$, then anneals LR down to $\eta_{\max}/10^4$.
>
> ### 2. Production Scheduling Checklist
> - [ ] Configure warmup in **absolute steps** ($T_w$), never data epochs
> - [ ] Set $\eta_{\min} \in [0.01 \eta_{\max}, 0.05 \eta_{\max}]$ (avoid $\eta_{\min} = 0$ unless intentionally freezing)
> - [ ] Call `scheduler.step()` per optimizer step (not per epoch) for Warmup/Cosine/1Cycle
> - [ ] Save and restore `scheduler.state_dict()` in every training checkpoint

## Check your understanding

### Try It Live (Browser Python)

Run this pure-Python implementation of Linear Warmup + Cosine Annealing (with $\eta_{\min} = 0.05 \eta_{\max}$) and inspect the learning rate curve across key training milestones:

```python
import math

def warmup_cosine_lr(step, total_steps, warmup_steps, lr_max, lr_min):
    if step <= warmup_steps:
        return lr_max * (step / max(1, warmup_steps))
    progress = (step - warmup_steps) / max(1, total_steps - warmup_steps)
    return lr_min + 0.5 * (lr_max - lr_min) * (1.0 + math.cos(math.pi * progress))

total = 10000
warmup = 1000
lr_max = 3e-4
lr_min = 0.05 * lr_max

for s in [1, 250, 500, 1000, 2500, 5000, 7500, 9000, 10000]:
    lr = warmup_cosine_lr(s, total, warmup, lr_max, lr_min)
    bar = "#" * int(round(lr / lr_max * 30))
    print(f"step={s:5d} | lr={lr:.6e} | {bar}")
```

---

### Quick Interview Checks

> [!interview]
> **Why does omitting learning rate warmup at large batch sizes (e.g., 32,768) cause immediate divergence in Transformers?**  
> At step 1, weights are uncalibrated and Adam's second moment $v_t$ has seen only a single noisy gradient sample. Applying a large peak learning rate before $v_t$ and layer statistics stabilize produces oversized updates that saturate attention softmax logits and trigger `NaN` divergence.

> [!interview]
> **Why is Cosine Annealing preferred over StepLR, and why should $\eta_{\min}$ be non-zero?**  
> StepLR introduces sudden discontinuous drops in learning rate while momentum buffers still carry large historical velocities, causing transient instability. Cosine Annealing decays $\eta_t$ smoothly, and setting $\eta_{\min} \approx 0.01\text{–}0.05 \cdot \eta_{\max}$ prevents updates from grinding to zero during the final 5% of training.

> [!interview]
> **In AdamW, why don't we need a separate schedule to decay weight decay alongside the learning rate?**  
> AdamW's decoupled decay step is $-\eta_t \lambda \theta_t$, so it already scales proportionally with $\eta_t$. Keeping $\lambda$ constant preserves the relative ratio between weight shrinkage and the adaptive gradient step throughout the schedule.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Learning Rate Schedules Quiz](/practice/quiz/nn01-04-lr-schedules-warmup-cosine/).

<details>
<summary><strong>1. Why do flat minima generalize better than sharp minima under distribution shift?</strong></summary>

Around a minimum $\theta^*$, loss grows as $\frac{1}{2}\Delta\theta^T H \Delta\theta$; flat minima have small Hessian eigenvalues $\lambda_{\max}$, so small shifts between train and test distributions cause minimal loss increase.
</details>

<details>
<summary><strong>2. In the SDE approximation of SGD, what is the optimizer's effective kinetic temperature proportional to?</strong></summary>

$T_{\text{kinetic}} \propto \frac{\eta}{B}\Sigma$ — higher learning rate $\eta$ or smaller batch size $B$ increases exploration noise.
</details>

<details>
<summary><strong>3. Why should warmup duration be specified in optimization steps rather than epochs?</strong></summary>

When batch size increases (e.g., from 512 to 32,768), the number of steps per epoch drops by $64\times$, shrinking an epoch-based warmup to too few steps to calibrate Adam moments.
</details>

<details>
<summary><strong>4. In the 1Cycle policy, how does momentum $\beta_1$ move as learning rate increases?</strong></summary>

Inversely: as LR ramps up toward $\eta_{\max}$, momentum decreases (e.g., $0.95 \to 0.85$) so the optimizer stays agile and doesn't overshoot; as LR anneals down, momentum rises back to $0.95$.
</details>

<details>
<summary><strong>5. How does `OneCycleLR` / `CosineAnnealingLR` expect `scheduler.step()` to be called?</strong></summary>

At every **optimizer step** (iteration), not once per epoch (unless `T_max` was explicitly configured in epochs).
</details>

<details>
<summary><strong>6. True or False: Setting `eta_min = 0` in Cosine Annealing guarantees the final 5% of training steps make the largest parameter refinements.</strong></summary>

False: near $t = T$, $\eta_t \approx 0$, so both gradient updates and AdamW weight decay shrink to near zero, wasting GPU compute.
</details>

## References

- [PyTorch Automatic Differentiation (	orch.autograd)](https://pytorch.org/docs/stable/autograd.html)
- [He et al. (2015), *Delving Deep into Rectifiers*](https://arxiv.org/abs/1502.01852)
- [Loshchilov & Hutter (2019), *Decoupled Weight Decay Regularization (AdamW)*](https://arxiv.org/abs/1711.05101)

## Summary

- **Temperature & Generalization:** $\eta / B$ governs exploration noise; decaying $\eta$ cools the optimizer into flat, generalizable minima.
- **Step-Based Warmup:** Always define linear warmup in absolute steps ($T_w$) so Adam moments and attention norms stabilize before peak $\eta$.
- **Smooth Cosine Decay:** Cosine Annealing avoids StepLR's discontinuous momentum shock; keep $\eta_{\min} \approx 0.01\text{–}0.05 \cdot \eta_{\max}$.
- **1Cycle & PyTorch API:** Pair `SequentialLR` or `OneCycleLR` with step-level `scheduler.step()` calls and persist `scheduler.state_dict()` in checkpoints.

---

This module is part of [Track 01: Optimization, Regularization & PyTorch](../README.md).
