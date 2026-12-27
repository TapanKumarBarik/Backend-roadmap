# Training with Differential Privacy

<!-- hero: hld -->
**Track 14: Privacy & Causal Inference · Lesson 3 of 8** · Prerequisites: [Differential Privacy Basics](../01-differential-privacy-basics/README.md), [Track 12: Optimisation for ML](../../12-optimisation-for-ml/README.md)

> [!sixty]
> 1. **DP-SGD makes every training step differentially private.** At each step, it computes **per-sample gradients**, clips each sample's $L_2$ norm to $C$, averages them, and adds Gaussian noise $\mathcal{N}(0, \sigma^2 C^2 I)$ before updating weights.
> 2. **Per-sample clipping enforces finite sensitivity.** Neural network gradients are otherwise unbounded; clipping $\tilde{g}_i = g_i / \max(1, \|g_i\|_2 / C)$ guarantees $\Delta_2 = C$ (or $2C$ under add/remove vs. replace).
> 3. **Privacy amplification by subsampling + RDP accounting make training viable.** Sampling Poisson minibatches of fraction $q = L/N$ shrinks per-step privacy loss, and **Rényi Differential Privacy (RDP)** / PRV accountants track thousands of steps tightly—far better than naive composition.
> 4. **BatchNorm breaks DP-SGD.** Batch normalization mixes statistics across samples in a minibatch, leaking one sample's features into another's gradient; use **GroupNorm**, **LayerNorm**, or **BatchRenorm** instead.
> 5. **Hyperparameter tuning consumes privacy budget too.** Running 50 grid-search runs and picking the best validation accuracy without accounting leaks $\varepsilon$—use private hyperparameter selection or public pre-training + private fine-tuning.

## Roadmap

Adding noise to a single database count is straightforward, but training a deep neural network requires tens of thousands of gradient updates over the same sensitive dataset. Naive composition would blow past any useful privacy budget in a single epoch. **DP-SGD** (Abadi et al., 2016) solves this by bounding per-sample gradient sensitivity and pairing Poisson subsampling with tight **Rényi Differential Privacy (RDP)** accounting.

After this lecture you will be able to:
- Trace the four exact steps of **DP-SGD**: per-sample gradients, $L_2$ clipping, Gaussian noise addition, and parameter update.
- Compute the noise scale $\sigma C / L$ and explain the bias-variance trade-off of choosing clipping threshold $C$ and batch size $L$.
- Track cumulative $(\varepsilon, \delta)$ across $T$ steps using **Rényi Differential Privacy (RDP)** and **subsampling amplification**.
- Diagnose and fix production DP-SGD blockers: **BatchNorm cross-sample leakage**, per-sample gradient VRAM overhead, and **privacy leakage during hyperparameter search**.

> [!key]
> DP-SGD does not add noise to the training data or only once at the end—it clips **each individual sample's gradient** to $L_2$ norm $C$ at every step, then adds Gaussian noise scaled to $\sigma C$ so no single training example can pull the weights too far.

<!-- play: ml-causal-confounder-lab -->

---

## Why This Matters

In 2021, a healthcare startup trained a clinical risk model using a standard PyTorch training loop and "added Gaussian noise to the final model weights" right before deployment, claiming $(\varepsilon=2.0, \delta=10^{-5})$-DP. During a security review, an auditor asked: *"What was the $L_2$ sensitivity of the final weight vector after 40 epochs of SGD?"*

Because individual gradients were never clipped and no noise was added during the 40 epochs of updates, the true global sensitivity of the final weights was effectively unbounded. Worse, the model had used `BatchNorm2d` layers—so even when the team switched to Opacus (PyTorch's DP library), the library threw a validation error because BatchNorm's running mean and variance leaked cross-sample statistics within every minibatch.

In production ML systems, DP-SGD introduces three distinct engineering realities:
1. **Throughput & Memory Bottleneck:** Standard autograd averages gradients across a batch in one backward pass. DP-SGD needs **per-sample gradients** to clip each row individually, increasing memory footprint unless using vectorized hooks (`functorch`/`vmap`) or **ghost clipping**.
2. **Utility-Privacy Cliff:** Small batch sizes ($L=32$) with high noise multiplier ($\sigma=1.5$) drown the signal in $\frac{\sigma C}{L}$ noise. Scaling to large virtual batches ($L=4096$) via gradient accumulation dramatically improves accuracy at the same $(\varepsilon, \delta)$.
3. **Public Pre-Training + Private Fine-Tuning:** Training a ResNet or Transformer from scratch with $\varepsilon=1.0$ often loses 15–30% accuracy. Pre-training on public data and fine-tuning only the last layers (or LoRA adapters) with DP-SGD routinely recovers near-non-private accuracy at $\varepsilon \le 3.0$.

---

## 1. Architectural & Mathematical Foundations

### The DP-SGD Algorithm (Abadi et al., 2016)

At each training step $t \in \{1, \dots, T\}$:

```mermaid
flowchart LR
    B["Poisson Subsample\nBatch B_t (prob q = L/N)"] --> G["Per-Sample Gradients\ng_i = grad L(theta_t, x_i)"]
    G --> C["L2 Clipping\ng_tilde_i = g_i / max(1, ||g_i||_2 / C)"]
    C --> N["Sum + Gaussian Noise\n(1/L) * (sum g_tilde_i + N(0, sigma^2 C^2 I))"]
    N --> U["SGD / Adam Update\ntheta_{t+1} = theta_t - eta * g_bar"]
```

> [!model]
> Think of DP-SGD like **a town hall vote where every speaker's microphone volume is capped at $C$ decibels**, and a constant hum of white noise ($\sigma C$) plays in the room. A passionate outlier cannot shout louder than $C$, so the crowd's average direction comes through while any single voice is drowned in the hum.

Formally, for minibatch $B_t$ of expected size $L = qN$:

1. **Per-sample gradient:** $g_t(x_i) = \nabla_{\theta_t} \ell(\theta_t, x_i)$ for each $x_i \in B_t$.
2. **$L_2$ norm clipping:**
   $$\bar{g}_t(x_i) = \frac{g_t(x_i)}{\max\left(1, \frac{\|g_t(x_i)\|_2}{C}\right)}$$
   This guarantees $\|\bar{g}_t(x_i)\|_2 \le C$, bounding the $L_2$ sensitivity of the sum $\sum_{i \in B_t} \bar{g}_t(x_i)$ under add/remove adjacency to $\Delta_2 = C$.
3. **Add Gaussian noise & average:**
   $$\tilde{g}_t = \frac{1}{L} \left( \sum_{i \in B_t} \bar{g}_t(x_i) + \mathcal{N}\big(0, \sigma^2 C^2 I_d\big) \right)$$
4. **Update parameters:** $\theta_{t+1} \leftarrow \theta_t - \eta_t \tilde{g}_t$.

#### Hand-Worked Numeric Example: One Step of DP-SGD

Suppose $C = 1.0$, $\sigma = 1.2$, expected batch size $L = 4$, and two 2D per-sample gradients in a slice are:
- $g_1 = (0.6, 0.8) \implies \|g_1\|_2 = \sqrt{0.36 + 0.64} = 1.0 \le C$ (unchanged: $\bar{g}_1 = (0.6, 0.8)$).
- $g_2 = (3.0, 4.0) \implies \|g_2\|_2 = 5.0 > C$ (scaled by $1.0 / 5.0 = 0.2$: $\bar{g}_2 = (0.6, 0.8)$).

Notice that $g_2$ had $5\times$ larger norm, but clipping caps its influence to $C = 1.0$. The noise added to the sum has standard deviation $\sigma C = 1.2 \times 1.0 = 1.2$ per coordinate, so after dividing by $L = 4$, the effective noise std on $\tilde{g}_t$ is:

$$\text{std}(\text{noise per coord}) = \frac{\sigma C}{L} = \frac{1.2 \times 1.0}{4} = 0.30$$

Doubling $L$ to $400$ cuts the effective noise std by $100\times$ to $0.003$!

### Rényi Differential Privacy (RDP) Accounting

Why doesn't DP-SGD run out of budget in 10 steps? Two reasons:
1. **Privacy Amplification by Subsampling:** When each step samples records independently with probability $q = L/N \ll 1$, a single record only participates in $\approx qT$ steps, and its per-step privacy loss shrinks roughly by factor $q$.
2. **Rényi Differential Privacy (Mironov, 2017):** RDP measures privacy via Rényi divergence of order $\alpha > 1$:
   $$D_\alpha(P \| Q) = \frac{1}{\alpha - 1} \ln \mathbb{E}_{x \sim Q}\left[\left(\frac{P(x)}{Q(x)}\right)^\alpha\right]$$
   A subsampled Gaussian mechanism satisfies $(\alpha, \varepsilon_{\text{RDP}}(\alpha))$-RDP, which **composes additively** across $T$ steps: $\varepsilon_{\text{RDP}}^{\text{total}}(\alpha) = T \cdot \varepsilon_{\text{RDP}}(\alpha)$. At the end of training, we convert RDP back to $(\varepsilon, \delta)$-DP by minimizing over $\alpha > 1$:
   $$\varepsilon(\delta) = \min_{\alpha > 1} \left\{ T \cdot \varepsilon_{\text{RDP}}(\alpha) + \frac{\ln(1/\delta)}{\alpha - 1} \right\}$$

> [!pitfall]
> **Uniform random shuffling vs. Poisson subsampling:** Most theoretical RDP accountants assume **Poisson subsampling** (each row included independently with probability $q = L/N$, producing variable batch sizes). Standard `DataLoader(shuffle=True)` partitions into fixed-size batches without replacement, which has slightly different accounting—use Poisson samplers in production libraries (Opacus, JAX-Privacy) when strict audit guarantees are required.

### Hyperparameter Sensitivity in DP-SGD

| Hyperparameter | Effect on Privacy ($\varepsilon$) | Effect on Model Utility | Production Tuning Guidance |
| :--- | :--- | :--- | :--- |
| **Noise multiplier $\sigma$** | Larger $\sigma \implies$ much smaller $\varepsilon$ | Larger $\sigma \implies$ noisier updates | Start with $\sigma \in [0.8, 2.0]$; solve for $\sigma$ given target $(\varepsilon, \delta, T, q)$ |
| **Clipping norm $C$** | Does **not** directly change $\varepsilon$ (since noise scales with $\sigma C$) | Too small clips signal (bias); too large inflates noise $\sigma C$ | Set $C$ near the median per-sample gradient norm ($0.5$–$2.0$) |
| **Batch size $L$** | Larger $q = L/N$ increases per-step $\varepsilon$, but fewer steps needed | Effective noise scales as $\frac{\sigma C}{L}$—large $L$ helps! | Use large virtual batches ($L = 512$–$4096$) via gradient accumulation |
| **Epochs $E$ ($T = E N / L$)** | More steps $T$ increases $\varepsilon$ ($\propto \sqrt{T}$) | More steps improve convergence until noise dominates | Stop early; private fine-tuning often peaks in $3$–$15$ epochs |

---

## 2. Production Implementation & Try It Live

### Try It Live (Browser Python)

This pure-Python script implements **DP-SGD from scratch** on a 2D binary logistic regression task, including per-sample gradient computation, $L_2$ norm clipping ($C$), Gaussian noise addition ($\sigma C$), and a simplified **RDP-to-$(\varepsilon, \delta)$ privacy accountant** (using the large-noise / small-$q$ asymptotic RDP bound $\varepsilon_{\text{RDP}}(\alpha) \approx \frac{\alpha q^2}{2\sigma^2}$ for intuition, exact for small $q$):

```python
import math
import random

def sigmoid(z):
    if z >= 0:
        return 1.0 / (1.0 + math.exp(-z))
    ez = math.exp(z)
    return ez / (1.0 + ez)

def make_dataset(n=400, seed=42):
    rng = random.Random(seed)
    data = []
    for _ in range(n):
        y = 1 if rng.random() < 0.5 else 0
        mean = 1.1 if y == 1 else -1.1
        x1 = rng.gauss(mean, 0.9)
        x2 = rng.gauss(mean * 0.7, 0.9)
        data.append(([x1, x2, 1.0], y))  # [x1, x2, bias]
    return data

def accuracy(weights, data):
    correct = 0
    for x, y in data:
        p = sigmoid(sum(w * xi for w, xi in zip(weights, x)))
        pred = 1 if p >= 0.5 else 0
        if pred == y:
            correct += 1
    return correct / len(data)

def rdp_to_eps(steps, q, sigma, delta=1e-5):
    # Subsampled Gaussian RDP upper bound (valid for small q, moderate sigma):
    # eps_step(alpha) ~ alpha * q^2 / (2 * sigma^2) when q << 1
    best_eps = float("inf")
    for alpha in [1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64]:
        eps_rdp = steps * (alpha * (q ** 2)) / (2.0 * (sigma ** 2))
        eps = eps_rdp + math.log(1.0 / delta) / (alpha - 1.0)
        if eps < best_eps:
            best_eps = eps
    return best_eps

def train_dp_sgd(train_data, test_data, epochs=12, batch_size=32, lr=0.5, C=1.0, sigma=0.0, seed=7):
    rng = random.Random(seed)
    N = len(train_data)
    q = batch_size / N
    w = [0.0, 0.0, 0.0]
    steps = 0

    for _ in range(epochs):
        # Poisson subsampling
        num_batches = max(1, N // batch_size)
        for _ in range(num_batches):
            batch = [row for row in train_data if rng.random() < q]
            if not batch:
                continue
            grad_sum = [0.0, 0.0, 0.0]
            for x, y in batch:
                p = sigmoid(sum(wi * xi for wi, xi in zip(w, x)))
                err = p - y
                g = [err * xi for xi in x]
                norm = math.sqrt(sum(gi * gi for gi in g))
                scale = min(1.0, C / (norm + 1e-12))
                for j in range(3):
                    grad_sum[j] += g[j] * scale

            for j in range(3):
                noise = rng.gauss(0.0, sigma * C) if sigma > 0 else 0.0
                w[j] -= lr * (grad_sum[j] + noise) / batch_size
            steps += 1

    acc = accuracy(w, test_data)
    eps = 0.0 if sigma == 0 else rdp_to_eps(steps, q, sigma)
    return acc, eps, steps

train_data = make_dataset(400, seed=1)
test_data = make_dataset(400, seed=2)

for label, sig in [("Non-private SGD (sigma=0)", 0.0), ("Weak DP (sigma=1.0)", 1.0), ("Strong DP (sigma=2.0)", 2.0)]:
    acc, eps, steps = train_dp_sgd(train_data, test_data, sigma=sig)
    eps_str = "inf" if sig == 0 else f"{eps:.2f}"
    print(f"{label:26s} | steps={steps:3d} | eps(delta=1e-5)={eps_str:>5s} | test_acc={acc:.3f}")
```

---

## 3. Common Pitfalls & Case Study

### Architectural & Systems Pitfalls

1. **BatchNorm Leakage:** `BatchNorm` normalizes each activation using the batch mean and variance, making sample $i$'s gradient depend on sample $j$'s features. This violates per-sample sensitivity bounds. Replace with `GroupNorm`, `LayerNorm`, or `InstanceNorm`.
2. **Ghost Clipping for Transformers:** Materializing full per-sample gradients for a 1B-parameter model requires $L \times 1\text{B}$ floats (terabytes of VRAM). **Ghost clipping** computes per-sample gradient *norms* in a first pass using only activations and backpropagated errors ($O(\text{batch} \times \text{seq})$), then scales the loss per sample and runs a single standard backward pass.
3. **Hyperparameter Tuning Leakage:** Sweeping 30 learning rates and picking the best test accuracy leaks information about the private dataset. Either tune on public proxy data or use **Private Selection** (Liu & Talwar, 2019), which adds a small privacy overhead.

### Case Study: Private Fine-Tuning of a Clinical Triage Classifier

A hospital network needed a model to route patient intake messages into 6 triage categories ($\varepsilon \le 3.0, \delta = 10^{-5}$).
- **Attempt 1 (From Scratch):** Training a 4-layer CNN from random weights with DP-SGD ($\sigma = 1.3, C = 1.0, L = 64$) achieved only **58.4% accuracy** (vs. 89.2% non-private).
- **Attempt 2 (Public Pre-Training + Private Fine-Tuning):** They initialized from a publicly pre-trained DistilBERT encoder, replaced `LayerNorm` safely, froze the bottom layers, and fine-tuned the classification head + top 2 layers using DP-Adam with virtual batch size $L = 1024$ (via gradient accumulation) for 6 epochs.
- **Outcome:** Accuracy jumped to **86.7%** at $(\varepsilon = 2.4, \delta = 10^{-5})$, and canary exposure dropped from `14.2 bits` to `0.4 bits`.

---

> [!cheatsheet] Training with Differential Privacy — Master Cheat Sheet
> ### 1. DP-SGD Core Equations
> - **Clipping:** $\bar{g}_i = g_i / \max(1, \|g_i\|_2 / C)$.
> - **Noised Update:** $\tilde{g}_t = \frac{1}{L}\big(\sum_{i \in B_t} \bar{g}_i + \mathcal{N}(0, \sigma^2 C^2 I)\big)$.
> - **Effective Noise Scale:** $\frac{\sigma C}{L}$ per coordinate (larger batch $L$ reduces relative noise!).
>
> ### 2. Privacy Accounting
> - **Poisson Subsampling:** Include each row independently with probability $q = L/N$.
> - **RDP Conversion:** $\varepsilon(\delta) = \min_{\alpha > 1} \big\{ T \cdot \varepsilon_{\text{RDP}}(\alpha) + \frac{\ln(1/\delta)}{\alpha - 1} \big\}$.
>
> ### 3. Production Checklist
> - [ ] Replace all `BatchNorm` layers with `GroupNorm` or `LayerNorm`
> - [ ] Use Poisson subsampling (not standard fixed-batch shuffling) if strict DP guarantees are audited
> - [ ] Scale virtual batch size $L$ via gradient accumulation to suppress $\sigma C / L$ noise
> - [ ] Prefer public pre-training + DP fine-tuning over training from scratch

---

## Interview questions

> [!interview]
> **Why does `BatchNorm` break DP-SGD, and what should you use instead?**  
> `BatchNorm` computes the mean and variance across all examples in a minibatch, coupling sample $i$'s forward activation and backward gradient to every other sample $j$ in the batch. Consequently, changing one training example alters the gradients of all other examples in the batch, breaking the $\Delta_2 = C$ per-sample sensitivity bound. Use **GroupNorm**, **LayerNorm**, or **InstanceNorm**, which normalize strictly within each individual sample.

> [!interview]
> **In DP-SGD, why does increasing the batch size $L$ improve model accuracy even though $q = L/N$ increases per-step privacy loss?**  
> The Gaussian noise standard deviation added to the summed gradients is $\sigma C$ (independent of $L$), so after dividing by $L$, the per-coordinate noise on the average gradient is $\frac{\sigma C}{L}$. Larger batches $L$ shrink gradient noise linearly ($1/L$) while subsampling amplification only degrades $\varepsilon$ sublinearly, allowing much higher signal-to-noise ratio for a fixed $(\varepsilon, \delta)$ budget.

> [!interview]
> **Why does training a model from scratch with DP-SGD underperform compared to public pre-training + private fine-tuning?**  
> Training from random initialization requires learning low-level representations from scratch across thousands of noisy steps, where $\sigma C / L$ noise easily overwhelms small early gradients. Pre-training on public data learns rich features with zero privacy cost, leaving only a low-dimensional adaptation or classification head to be fine-tuned privately in a few epochs.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Training with Differential Privacy Quiz](/practice/quiz/ml-priv-training-with-dp-sgd/).

<details>
<summary><strong>1. What are the two operations DP-SGD adds to standard SGD at every step?</strong></summary>

1) **Per-sample $L_2$ gradient clipping** to bound sensitivity to $C$, and 2) **Gaussian noise addition** $\mathcal{N}(0, \sigma^2 C^2 I)$ to the summed clipped gradients.
</details>

<details>
<summary><strong>2. If a per-sample gradient has $g_i = (6, 8)$ and clipping norm $C = 2.0$, what is the clipped gradient $\bar{g}_i$?</strong></summary>

$\|g_i\|_2 = \sqrt{36 + 64} = 10.0 > 2.0$, so $\bar{g}_i = (6, 8) \times \frac{2.0}{10.0} = (1.2, 1.6)$, which has $L_2$ norm $2.0$.
</details>

<details>
<summary><strong>3. Why does DP-SGD use Rényi Differential Privacy (RDP) instead of basic sequential composition?</strong></summary>

Basic composition adds $\varepsilon$ linearly across $T$ steps and ignores Poisson subsampling amplification, yielding vacuous bounds ($\varepsilon > 1000$). RDP tracks moments tightly across thousands of subsampled Gaussian steps, giving $\sim \sqrt{T}$ scaling.
</details>

<details>
<summary><strong>4. What is the effective noise standard deviation per coordinate on the averaged gradient $\tilde{g}_t$ in DP-SGD?</strong></summary>

$\frac{\sigma C}{L}$, where $\sigma$ is the noise multiplier, $C$ is the clipping threshold, and $L$ is the batch size.
</details>

<details>
<summary><strong>5. Does increasing the clipping norm $C$ directly increase the formal privacy loss $\varepsilon$ for a fixed noise multiplier $\sigma$?</strong></summary>

No—because the Gaussian noise standard deviation $\sigma C$ scales proportionally with $C$, the signal-to-noise ratio in the privacy analysis depends on $\sigma$, not $C$. However, $C$ strongly affects *optimization utility* (bias vs. noise variance).
</details>

<details>
<summary><strong>6. Why does running 50 hyperparameter tuning trials on private data and publishing only the best model still leak privacy?</strong></summary>

The act of selecting the best-performing hyperparameter configuration depends on the private validation/training data; without private selection accounting, the chosen hyperparameters themselves leak information about the dataset.
</details>

## Summary

- **DP-SGD** bounds per-sample influence via $L_2$ clipping ($C$) and masks individual contributions with Gaussian noise ($\sigma C$).
- **Subsampling + RDP Accounting** enable thousands of training steps under practical $(\varepsilon, \delta)$ budgets.
- **Large Virtual Batches** ($L$ via gradient accumulation) reduce effective gradient noise $\frac{\sigma C}{L}$ without increasing sensitivity.
- **Systems Hygiene:** Replace `BatchNorm` with `GroupNorm`/`LayerNorm`, use ghost clipping for large models, and leverage public pre-training + private fine-tuning.
- **Up Next:** [Federated Learning](../03-federated-learning/README.md) explores training across decentralized devices without centralizing raw data—and why decentralization alone is not differential privacy.

---

Previous: [Differential Privacy Basics](../01-differential-privacy-basics/README.md) · Next: [Federated Learning](../03-federated-learning/README.md) · Track overview: [Track: Privacy and Causal Inference](../README.md)
