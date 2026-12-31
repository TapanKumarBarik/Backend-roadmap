# Deep Learning & Neural Networks Practice Arena

Welcome to the **Deep Learning & Neural Networks Practice Arena**. Developing intuition for deep learning requires moving beyond high-level framework wrappers to derive gradient updates by hand and diagnose failing neural network training runs under time constraints.

> [!TIP]
> **First-principles practice:** Deriving one small backpropagation step by hand helps you trace gradients and spot shape errors before debugging a larger training run.

---

## 🎯 Flagship Practice Center Links

Test yourself in the interactive browser runners:

| Practice Category | Resource | Format & Scope |
| :--- | :--- | :--- |
| **Technical Interview** | [Deep Learning & Neural Networks Interview Set](/practice/interview/deep-learning-and-neural-networks) | 12 Senior Q&As on XOR, activations, VJPs, He init, AdamW, triage |
| **Coding Kata** | [Scalar Autograd Engine](/practice/code/scalar-reverse-autograd) | Implement reverse-mode automatic differentiation with topological DFS |
| **Interactive Quiz** | [Backpropagation & Autograd](/practice/quiz/backpropagation-and-autograd/) | Reverse-mode mechanics, vector-Jacobian products, chain rule |
| **Hands-On Exercise** | [Micrograd Autograd Engine](/practice/exercises/micrograd-autograd-engine) | Build a computational graph engine from scratch in Python |

---

## 📝 Hand-Calculation Backpropagation Drills

Practice computing these forward and backward passes by hand on paper before checking the derivations:

```mermaid
sequenceDiagram
    participant In as Input x
    participant L1 as Layer 1 (z1 = W1 x + b1)
    participant Act as ReLU Activation (a1)
    participant L2 as Layer 2 (z2 = W2 a1 + b2)
    participant Loss as MSE Loss L

    In->>L1: x = [1.0, 2.0]
    L1->>Act: z1 = W1 x + b1
    Act->>L2: a1 = max(0, z1)
    L2->>Loss: z2 = W2 a1 + b2, target y = 1.0
    Loss-->>L2: dL/dz2 = 2 * (z2 - y)
    L2-->>Act: dL/da1 = W2^T * (dL/dz2)
    Act-->>L1: dL/dz1 = dL/da1 * (z1 > 0)
    L1-->>In: dL/dW1 = (dL/dz1) * x^T
```

### Drill 1: Two-Layer Scalar Network by Hand
Given:
- Input $x = 2.0$, target $y = 1.0$.
- Layer 1 weight $w_1 = 0.5$, bias $b_1 = 0.0$.
- Layer 2 weight $w_2 = -1.0$, bias $b_2 = 1.0$.
- Activation $\text{ReLU}(z) = \max(0, z)$.
- Loss $L = \frac{1}{2} (\hat{y} - y)^2$.

**Forward Pass:**
1. $z_1 = w_1 x + b_1 = 0.5 \times 2.0 + 0 = 1.0$
2. $a_1 = \text{ReLU}(z_1) = \max(0, 1.0) = 1.0$
3. $z_2 = \hat{y} = w_2 a_1 + b_2 = -1.0 \times 1.0 + 1.0 = 0.0$
4. $L = \frac{1}{2} (0.0 - 1.0)^2 = 0.5$

**Backward Pass:**
1. Output sensitivity: $\frac{\partial L}{\partial \hat{y}} = \hat{y} - y = 0.0 - 1.0 = -1.0$
2. Layer 2 weight gradient: $\frac{\partial L}{\partial w_2} = \frac{\partial L}{\partial \hat{y}} \cdot a_1 = (-1.0) \times 1.0 = -1.0$
3. Layer 2 bias gradient: $\frac{\partial L}{\partial b_2} = \frac{\partial L}{\partial \hat{y}} \cdot 1 = -1.0$
4. Hidden activation sensitivity: $\frac{\partial L}{\partial a_1} = \frac{\partial L}{\partial \hat{y}} \cdot w_2 = (-1.0) \times (-1.0) = 1.0$
5. ReLU gate derivative: $\frac{\partial L}{\partial z_1} = \frac{\partial L}{\partial a_1} \cdot \mathbf{1}(z_1 > 0) = 1.0 \times 1.0 = 1.0$
6. Layer 1 weight gradient: $\frac{\partial L}{\partial w_1} = \frac{\partial L}{\partial z_1} \cdot x = 1.0 \times 2.0 = 2.0$
7. Layer 1 bias gradient: $\frac{\partial L}{\partial b_1} = \frac{\partial L}{\partial z_1} \cdot 1 = 1.0$

---

### Drill 2: Softmax Cross-Entropy Elegant Cancellation
Prove why the gradient of multi-class Cross-Entropy loss with Softmax activation collapses to $\nabla_z L = p - y$:
1. Let $p_i = \frac{e^{z_i}}{\sum_k e^{z_k}}$ and $L = -\sum_k y_k \ln(p_k)$.
2. Case $i = j$: $\frac{\partial p_i}{\partial z_i} = p_i (1 - p_i)$.
3. Case $i \neq j$: $\frac{\partial p_i}{\partial z_j} = -p_i p_j$.
4. Differentiating $L$ with respect to logit $z_j$:
   $$\frac{\partial L}{\partial z_j} = -\sum_k \frac{y_k}{p_k} \frac{\partial p_k}{\partial z_j} = -\frac{y_j}{p_j} (p_j (1 - p_j)) - \sum_{k \neq j} \frac{y_k}{p_k} (-p_k p_j)$$
5. Simplify the terms:
   $$\frac{\partial L}{\partial z_j} = -y_j (1 - p_j) + p_j \sum_{k \neq j} y_k = -y_j + y_j p_j + p_j \sum_{k \neq j} y_k = -y_j + p_j \sum_{\text{all } k} y_k$$
6. Since one-hot labels sum to 1 ($\sum_k y_k = 1$):
   $$\frac{\partial L}{\partial z_j} = p_j - y_j$$

---

## ⚡ PyTorch Shape & Tensor Debugging Drills

Master these 3 tensor shape transformations that frequently cause subtle bugs in neural networks:

### 1. The Accidental 1D Broadcasting Bug
```python
# Danger: y has shape (N,), but y_hat has shape (N, 1)
# y_hat - y will NOT produce (N, 1), it broadcasts into an (N, N) matrix!
y_hat = torch.randn(32, 1)
y_bad = torch.randn(32)
diff_bad = y_hat - y_bad  # Shape: (32, 32)! Silent memory and math explosion!

# Correct: Always match dimensional rank
y_good = y_bad.unsqueeze(1)  # Shape: (32, 1)
diff_good = y_hat - y_good   # Shape: (32, 1)
```

### 2. Batch Matrix Multiplication with `torch.bmm`
```python
# Query: (Batch, Num_queries, Dim) -> (16, 8, 64)
# Key:   (Batch, Num_keys, Dim)    -> (16, 12, 64)
# Attention scores: (Batch, Num_queries, Num_keys) -> (16, 8, 12)
Q = torch.randn(16, 8, 64)
K = torch.randn(16, 12, 64)
scores = torch.bmm(Q, K.transpose(1, 2))  # (16, 8, 64) x (16, 64, 12) = (16, 8, 12)
```

### 3. Proper Gradient Zeroing
```python
# Clear gradients at the start of each optimizer step unless intentionally accumulating microbatches.
optimizer.zero_grad(set_to_none=True)
loss.backward()
optimizer.step()
```

---

## 🔬 Training Failure Triage Checklist

When a neural network training loop misbehaves, run through this 5-step triage procedure:

1. **Sanity Check (Overfit Single Batch):**
   - Take 4 to 8 training samples and train for 100 epochs without weight decay or dropout.
   - If training loss does not plunge to near $0.0$, the bug is in the forward pass, loss formulation, or backward step—not your hyperparameters.
2. **NaN Loss Detection:**
   - Enable PyTorch anomaly detection: `torch.autograd.set_detect_anomaly(True)`.
   - Identify the first non-finite tensor and inspect its operation and input domain. Use an epsilon only when the mathematical quantity is expected to be nonnegative or nonzero; it cannot repair an invalid negative square-root input.
3. **Exploding Gradients:**
   - Print total gradient norm before the optimizer step:
     ```python
     norm = torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)
     ```
   - Compare norms across steps and layers, then inspect the loss, activation scale, initialization, and update size. A large raw norm has no universal failure threshold, and the current learning rate does not directly set the current gradient.
4. **Dead Neurons (Zero Gradient):**
   - If a ReLU unit is negative for every training sample, its local gradient can remain zero. Check activation and gradient rates across a batch; a negative value for one sample does not mean the unit is permanently inactive.
   - Switch hidden layers to `LeakyReLU(negative_slope=0.01)` or `GELU()` and verify gradients resume flowing.
5. **Loss Plateauing:**
   - Check feature scales and use normalization appropriate to the data and model. Unscaled features can make optimization harder, but do not always stall training.

---

## 🧩 Box-Joining & Dash-Matching Active Recall Drills

Connect deep learning architecture components across dashed lines:

```mermaid
flowchart LR
    subgraph LayerBoxes["Architecture Boxes"]
        L1["[Box 1: Residual Skip Connection]"]
        L2["[Box 2: Layer Normalization]"]
        L3["[Box 3: Inverted Dropout]"]
        L4["[Box 4: Kaiming Initialization]"]
        L5["[Box 5: AdamW Optimizer]"]
    end

    subgraph MechBoxes["Operational Mechanism Boxes"]
        M1["[Mechanism A: Identity highway path preserving gradient norms]"]
        M2["[Mechanism B: Sample-independent feature normalization for Transformers]"]
        M3["[Mechanism C: Scaling active neurons by 1/(1-p) during training]"]
        M4["[Mechanism D: Scaling variance by 2/D_in to counter ReLU variance halving]"]
        M5["[Mechanism E: Decoupled weight decay applied directly to parameters]"]
    end

    L1 -.-|"Dashes: Identity highway"| M1
    L2 -.-|"Dashes: Channel normalization"| M2
    L3 -.-|"Dashes: Training-time scale"| M3
    L4 -.-|"Dashes: Non-linear variance preservation"| M4
    L5 -.-|"Dashes: True weight decay"| M5
```

---

## ✍️ Fill-in-the-Blanks with Dashes (`___`) Speed Drills

- [ ] **1. XOR Linearity:** A single perceptron computes a single linear `_______` (hyperplane/manifold), making it incapable of solving the non-linear XOR gate without a hidden layer. *(Answer: hyperplane)*
- [ ] **2. Backpropagation VJP:** In reverse-mode automatic differentiation, backprop computes the Vector-Jacobian Product (VJP) in `____` space per operation, avoiding the materialization of the full Jacobian matrix. *(Answer: O(1))*
- [ ] **3. Dying ReLU:** Standard ReLU neurons can permanently die when large negative gradients push biases to large negative values, causing the activation and its derivative to become `____` across all inputs. *(Answer: 0.0)*
- [ ] **4. Softmax Cross-Entropy Derivative:** For multiclass classification with logits $z$ and one-hot labels $y$, the analytical gradient of the cross-entropy loss with respect to logit $z$ is simply $\nabla_z L = `_______`$. *(Answer: $p - y$)*
- [ ] **5. Inverted Dropout Inference:** Inverted dropout multiplies active neurons by $1 / (1 - p)$ during `_______` (training/testing), which ensures that testing/inference requires `____` extra computations or parameter alterations. *(Answer: training; zero)*

---

## 🧮 Architecture & Systems Calculation Drills

Work through each drill on paper before expanding the `<details>` solution.

### Drill 3: CNN Output Dimensions & Receptive Field
1. An input feature map of shape `(B, 32, 32, 32)` passes through `Conv2d(32, 64, kernel_size=3, padding=1, stride=2)`. What is the output spatial shape?
2. A 3-layer conv stack has: Layer 1 (`K=3, S=1`), Layer 2 (`K=3, S=2`), Layer 3 (`K=3, S=1`). What is the receptive field of a single neuron in Layer 3?

<details>
<summary>Show Solution</summary>

1. Using $H_{\text{out}} = \left\lfloor \frac{H_{\text{in}} + 2P - K}{S} \right\rfloor + 1$:
   $$H_{\text{out}} = \left\lfloor \frac{32 + 2(1) - 3}{2} \right\rfloor + 1 = \left\lfloor \frac{31}{2} \right\rfloor + 1 = 15 + 1 = 16$$
   Output shape: **`(B, 64, 16, 16)`**.
2. Track receptive field $R$ and effective stride (jump) $j$:
   - Start: $R_0 = 1, j_0 = 1$
   - Layer 1 ($K=3, S=1$): $R_1 = 1 + (3 - 1)\cdot 1 = 3$, $j_1 = 1 \cdot 1 = 1$
   - Layer 2 ($K=3, S=2$): $R_2 = 3 + (3 - 1)\cdot 1 = 5$, $j_2 = 1 \cdot 2 = 2$
   - Layer 3 ($K=3, S=1$): $R_3 = 5 + (3 - 1)\cdot 2 = \mathbf{9}$

</details>

---

### Drill 4: Parameter & GPU Memory Accounting
A Transformer block has $d_{\text{model}} = 1024$ and MLP expansion $4\times$ ($d_{\text{ff}} = 4096$).
1. Roughly how many parameters are in a single Attention + MLP block (ignoring biases and LayerNorm)?
2. For a 1B-parameter model trained with AdamW in mixed precision (FP16 weights + FP32 master weights + FP32 Adam $m, v$ states + FP16 gradients), how many GB of static GPU memory are required *before* activations?

<details>
<summary>Show Solution</summary>

1. **Block parameters:**
   - Self-Attention ($W_Q, W_K, W_V, W_O$, each $d_{\text{model}} \times d_{\text{model}}$): $4 d_{\text{model}}^2 = 4(1024^2) \approx 4.19\text{M}$
   - MLP ($W_{\text{up}}, W_{\text{down}}$, each $d_{\text{model}} \times 4 d_{\text{model}}$): $8 d_{\text{model}}^2 = 8(1024^2) \approx 8.39\text{M}$
   - Total per block: $12 d_{\text{model}}^2 \approx \mathbf{12.58\text{M}}$ parameters.
2. **Mixed-precision AdamW static memory ($16$ bytes/param):**
   - FP16 weights: $2\text{ B}$ + FP16 gradients: $2\text{ B}$ + FP32 master weights: $4\text{ B}$ + Adam $m, v$: $8\text{ B}$ = **$16\text{ bytes/param}$**.
   - For $10^9$ params: $16 \times 10^9\text{ B} \approx \mathbf{16\text{ GB}}$ (or $14.9\text{ GiB}$).

</details>

---

### Drill 5: RNN & LSTM Numerical Gate Step
Consider a 1D LSTM cell with $x_t = 1.0$, $h_{t-1} = 0.5$, $c_{t-1} = 1.0$, and zero biases:
- Forget gate logit: $z_f = 0.5 x_t + 0.5 h_{t-1}$
- Input gate logit: $z_i = 1.0 x_t - 0.5 h_{t-1}$
- Candidate cell logit: $z_g = 1.0 x_t + 0.0 h_{t-1}$
- Output gate logit: $z_o = 0.5 x_t + 0.5 h_{t-1}$

Compute $f_t, i_t, g_t, c_t, o_t,$ and $h_t$.

<details>
<summary>Show Solution</summary>

1. $z_f = 0.5(1.0) + 0.5(0.5) = 0.75 \implies f_t = \sigma(0.75) \approx \mathbf{0.6792}$
2. $z_i = 1.0(1.0) - 0.5(0.5) = 0.75 \implies i_t = \sigma(0.75) \approx \mathbf{0.6792}$
3. $z_g = 1.0 \implies g_t = \tanh(1.0) \approx \mathbf{0.7616}$
4. New cell state: $c_t = f_t c_{t-1} + i_t g_t = 0.6792(1.0) + 0.6792(0.7616) \approx \mathbf{1.1964}$
5. Output gate & hidden state: $o_t = \sigma(0.75) \approx 0.6792 \implies h_t = o_t \tanh(c_t) = 0.6792 \cdot \tanh(1.1964) \approx \mathbf{0.5655}$

</details>

---

### Drill 6: Self-Attention Score & $\sqrt{d_k}$ Calculation
Given $d_k = 4$, query $\mathbf{q} = [1, 0, 1, 0]$, keys $\mathbf{k}_0 = [1, 0, 1, 0]$, $\mathbf{k}_1 = [0, 1, 0, 1]$, $\mathbf{k}_2 = [1, 1, 0, 0]$, and values $\mathbf{v}_0 = [1, 0]$, $\mathbf{v}_1 = [0, 1]$, $\mathbf{v}_2 = [0.5, 0.5]$:
1. Compute the scaled attention logits $\mathbf{q}\mathbf{K}^T / \sqrt{d_k}$.
2. Compute the Softmax attention weights and the resulting context vector.

<details>
<summary>Show Solution</summary>

1. Raw dot products: $[2.0, 0.0, 1.0]$. Dividing by $\sqrt{4} = 2$ gives scaled logits: **$[1.0, 0.0, 0.5]$**.
2. Softmax: $\exp([1.0, 0.0, 0.5]) \approx [2.7183, 1.0000, 1.6487]$ (sum $= 5.3670$).
   - Weights: **$[0.5065, 0.1863, 0.3072]$**.
   - Output: $0.5065[1, 0] + 0.1863[0, 1] + 0.3072[0.5, 0.5] = \mathbf{[0.6601, 0.3399]}$.

</details>

---

### Drill 7: VAE ELBO / KL & GAN Loss Interpretation
1. For a 1D VAE latent with encoder outputs $\mu = 1.0$ and $\log \sigma^2 = 0.0$, compute the KL divergence $D_{\text{KL}}(\mathcal{N}(\mu, \sigma^2) \,\|\, \mathcal{N}(0, 1))$.
2. In a standard GAN, the discriminator loss drops rapidly to $0.001$ while the generator loss climbs above $8.0$ and generated images look noisy. What failure mode is occurring and what is the fix?

<details>
<summary>Show Solution</summary>

1. Using $D_{\text{KL}} = -\frac{1}{2}\left(1 + \log \sigma^2 - \mu^2 - \sigma^2\right)$:
   $$D_{\text{KL}} = -\frac{1}{2}\left(1 + 0 - 1.0^2 - e^0\right) = -\frac{1}{2}(1 - 1 - 1) = \mathbf{0.5}$$
2. **Discriminator Saturation / Vanishing Generator Gradients:** The discriminator separates real and fake samples with near-100% confidence, leaving the generator with flat gradients. Fixes include using the **non-saturating generator loss** ($-\log D(G(z))$), **Wasserstein loss with gradient penalty (WGAN-GP)**, or **spectral normalization** on discriminator weights.

</details>

---

### Drill 8: Diffusion Forward Timestep Calculation
In a DDPM forward noising process, $x_t = \sqrt{\bar{\alpha}_t}\, x_0 + \sqrt{1 - \bar{\alpha}_t}\, \epsilon$.
If $x_0 = 2.0$, $\bar{\alpha}_t = 0.64$, and sampled noise $\epsilon = -0.5$, what is $x_t$, and what happens to the signal-to-noise ratio $\text{SNR}(t) = \frac{\bar{\alpha}_t}{1 - \bar{\alpha}_t}$ as $t \to T$?

<details>
<summary>Show Solution</summary>

1. $x_t = \sqrt{0.64}(2.0) + \sqrt{1 - 0.64}(-0.5) = 0.8(2.0) + 0.6(-0.5) = 1.6 - 0.3 = \mathbf{1.3}$.
2. As $t \to T$, $\bar{\alpha}_t \to 0$, so $\text{SNR}(t) \to 0$ and $x_T$ approaches pure isotropic Gaussian noise $\mathcal{N}(0, I)$.

</details>

---

### Drill 9: Graph Adjacency Normalization & Message Passing
In a Graph Convolutional Network (GCN), the normalized adjacency is $\hat{A} = \tilde{D}^{-1/2} \tilde{A} \tilde{D}^{-1/2}$ where $\tilde{A} = A + I$.
If node $0$ has degree $2$ (including self-loop) and node $1$ has degree $3$ (including self-loop), what edge weight $\hat{A}_{0, 1}$ scales the message from node $1$ to node $0$?

<details>
<summary>Show Solution</summary>

$$\hat{A}_{0, 1} = \frac{1}{\sqrt{\tilde{d}_0 \cdot \tilde{d}_1}} = \frac{1}{\sqrt{2 \times 3}} = \frac{1}{\sqrt{6}} \approx \mathbf{0.4082}$$
Symmetric normalization prevents high-degree hub nodes from blowing up feature magnitudes during aggregation.

</details>

---

### Drill 10: Deployment Latency Percentiles, Throughput & Quantization Sizing
1. A model has $80\text{M}$ parameters in FP32 ($4\text{ bytes/param}$). After $2\times$ distillation ($40\text{M}$ params) and INT8 quantization ($1\text{ byte/param}$), what is the new weight footprint and total compression ratio?
2. An inference endpoint has a mean service time of $4\text{ ms}$ per request and runs $c = 8$ independent workers. Assuming no other bottleneck, what is the ideal service-capacity upper bound? Why can P99 latency exceed P50 even when mean CPU utilization is $50\%$?

<details>
<summary>Show Solution</summary>

1. Original FP32 size: $80\text{M} \times 4\text{ B} = 320\text{ MB}$. Distilled INT8 size: $40\text{M} \times 1\text{ B} = \mathbf{40\text{ MB}}$, an **$8\times$ compression ratio**.
2. Ideal service-capacity upper bound: $\lambda = \frac{c}{W} = \frac{8}{0.004\text{ s}} = \mathbf{2,000\text{ req/s}}$ if all workers stay busy. Real sustainable throughput is lower once queueing, CPU contention, and request overhead are included; Little's Law alone does not establish capacity.
   P99 spikes far above P50 due to **Poisson burst arrivals** (micro-bursts queueing behind busy workers), **GC pauses**, **cold-start allocations**, or **event-loop blocking**.

</details>

---

### Drill 11: Debugging Unfamiliar Training Logs
Diagnose each real-world training log symptom and state the first fix to try:

1. **Log A:** `Epoch 1: train_loss=2.302, val_loss=2.303 | Epoch 10: train_loss=2.301, val_loss=2.302` (10-class classifier)
2. **Log B:** `Step 420: loss=0.41, grad_norm=3.2 | Step 421: loss=18.9, grad_norm=1420.5 | Step 422: loss=NaN`
3. **Log C:** `Epoch 1: train_acc=99.4%, val_acc=51.2%`

<details>
<summary>Show Diagnosis & Fixes</summary>

1. **Log A ($\ln(10) \approx 2.3026$ — stuck at random-guess entropy):** Gradients are not updating weights (learning rate too low, detached graph / missing `optimizer.step()`, or all ReLUs dead). Verify with a single-batch overfit test and inspect `grad_norm`.
2. **Log B (Gradient explosion into `NaN`):** Learning rate is too high or an unstable op (`log(0)`, `sqrt(0)`, FP16 overflow) triggered divergence. Add `clip_grad_norm_(model.parameters(), 1.0)`, lower LR or add warmup, and check mixed-precision `GradScaler`.
3. **Log C (Severe overfitting or train/val normalization leakage):** Model memorized training data (or `model.eval()` / `BatchNorm` / preprocessing differs between train and val). Verify `model.eval()` + identical normalization, then add weight decay, dropout, or data augmentation.

</details>


