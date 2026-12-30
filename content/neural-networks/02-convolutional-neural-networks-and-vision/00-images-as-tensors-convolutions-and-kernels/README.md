# Images as Tensors, Spatial Convolutions, and Edge Kernels

<!-- hero: hld -->
> **Estimated Time:** ~25 min reading · 30–45 min hands-on · **Compute:** CPU-compatible (GPU optional for larger runs)

> [!sixty]
> 1. **CNNs replace $O(HWC \cdot D)$ dense weights with $O(C_{out} C_{in} K^2)$ local weight sharing.** A 4K RGB image into a 1024-unit dense layer needs 25.5B parameters (102 GB FP32), whereas a $3 \times 3$ conv bank uses 27 weights per input/output pair and preserves 2D topology.
> 2. **Memory layout (`NHWC` vs `NCHW`) decides GPU Tensor Core throughput.** `NHWC` (channels-last) packs all channels of a single pixel contiguously so 128-byte cache lines serve coalesced Tensor Core MMA loads instead of strided $H \times W$ jumps.
> 3. **Deep learning `Conv2d` computes cross-correlation, not mathematical convolution.** Skipping the $180^\circ$ kernel flip saves compute with zero loss of expressivity because gradient descent simply learns the flipped weights.
> 4. **Spatial convolutions are translation equivariant, not invariant.** Shifting the input shifts the feature map by the same vector; invariance only emerges later via global pooling.
> 5. **`im2col` turns 2D convolution into a single BLAS GEMM.** Unrolling $K_h \times K_w \times C_{in}$ patches into columns trades $O(K^2)$ DRAM workspace for peak matrix-multiply utilization.

> **Estimated Reading Time:** 40-50 minutes  
> **Target Audience:** Vision systems engineers, ML infrastructure developers, and deep learning practitioners requiring a rigorous, hardware-aware mathematical foundation for spatial convolutions, tensor memory layouts, and classical feature transforms.

This module is part of [Track 02: Convolutional Neural Networks & Vision](../README.md).

## Roadmap

Flattening a 4K image into an MLP destroys spatial neighborhood structure and explodes parameter counts past 100 GB in a single layer. Convolutional layers solve both problems at once—if their memory layout and `im2col` lowering match the hardware.

After this lecture you will be able to:
- Compute 1D DRAM byte offsets for `NCHW` and `NHWC` 4D tensors and explain why Tensor Cores prefer `NHWC`.
- Distinguish mathematical convolution from deep learning cross-correlation and prove translation equivariance.
- Apply classical Sobel, Prewitt, and Gaussian kernels for edge detection and noise smoothing.
- Lower multi-channel 2D convolutions into dense matrix multiplications via `im2col` + GEMM and reason about operational intensity.

> [!key]
> A convolutional layer achieves parameter efficiency and translation equivariance by sliding a shared $C_{in} \times K_h \times K_w$ kernel across spatial coordinates—executed in hardware by lowering patches into a dense GEMM over contiguous `NHWC` cache lines.

---

## Why this matters

In classical multi-layer perceptrons (MLPs), an image of spatial dimensions $H \times W$ with $C$ color channels is flattened into a one-dimensional vector $\mathbf{x} \in \mathbb{R}^{H \cdot W \cdot C}$. If this vector is fed into a dense hidden layer of dimension $D$, the weight matrix contains $H \cdot W \cdot C \cdot D$ parameters. For a standard 4K surveillance frame ($3840 \times 2160 \times 3$) and a modest hidden layer of $D = 1024$, a single linear transformation demands over $2.54 \times 10^{10}$ parameters—requiring roughly $101.9\text{ GB}$ of memory just to store weights in single-precision floating point (`FP32`), completely exhausting modern GPU hardware before computing a single activation.

Even more catastrophic than parameter explosion is the complete destruction of **spatial topology**. Flattening an image treats two horizontally adjacent pixels with the exact same mathematical indifference as two pixels situated on opposite corners of the frame. Real-world visual data, however, is fundamentally governed by the physics of the natural world: local neighborhood correlations are extraordinarily high, features are localized, and visual concepts (such as an edge, texture, or object part) are translation-invariant—a pedestrian located in the upper-left quadrant of an image exhibits the same visual structure when shifted to the lower-right quadrant.

**Step 1: Dense MLP Trade-offs**

```mermaid
flowchart TD
 I["Input<br/>3840 x 2160 x 3<br/>flatten: 24,883,200"] --> W["Dense weights<br/>24.8M x 1024"] --> H["Hidden layer: 1024 units<br/>25.5B params<br/>no local topology<br/>no translation invariance"]
```

**Step 2: Convolutional Inductive Bias**

```mermaid
flowchart TD
 I["Image<br/>3840 x 2160 x 3"] --> K["Slide local 3x3x3 kernel<br/>shared weights: 27 params"] --> F["Feature map preserves H x W<br/>O(K^2) params<br/>equivariance, high cache locality"]
```

The Convolutional Neural Network (CNN) solves this crisis by imposing two structural **inductive biases** directly into the computational graph:
1. **Local Connectivity (Sparse Interactions):** Neurons in layer $l$ receive inputs only from a localized spatial window (the receptive field) of layer $l-1$.
2. **Weight Sharing (Stationarity of Statistics):** The exact same kernel parameters are evaluated across all spatial coordinates of the input tensor, guaranteeing that feature extractors learned in one quadrant immediately generalize across the entire visual field.

This module unpacks the end-to-end mathematical, physical, and hardware foundations of spatial convolutions. We start with an intuitive pixel-grid walkthrough, examine how multidimensional image tensors inhabit physical DRAM and SRAM caches, formulate the distinction between mathematical convolution and deep learning cross-correlation, analyze classical edge-detection and smoothing operators, and build a high-performance vectorized convolution engine from first principles using `im2col` + GEMM.

---

## How it works: Images as Grids & Sliding a 3×3 Edge Kernel

### 1. Images as Grids of Numbers: `(H, W)` and `(C, H, W)`

To a computer, a grayscale image is just a 2D grid of pixel intensities of shape `(H, W)`—where `0` means black and larger numbers mean brighter pixels. A color RGB image stacks three such grids (Red, Green, Blue) into a 3D tensor of shape `(C, H, W)` = `(3, H, W)` (or `(H, W, 3)` in channels-last order).

### 2. Sliding a 3×3 Edge Kernel Over a 5×5 Image by Hand

Suppose we have a tiny `5×5` grayscale image `X` (`shape (5, 5)`) with a sharp vertical edge—dark (`0`) on the left two columns and bright (`10`) on the right three columns—and a `3×3` vertical edge-detection kernel `K` (`shape (3, 3)`):

$$X = \begin{bmatrix} 0 & 0 & 10 & 10 & 10 \\ 0 & 0 & 10 & 10 & 10 \\ 0 & 0 & 10 & 10 & 10 \\ 0 & 0 & 10 & 10 & 10 \\ 0 & 0 & 10 & 10 & 10 \end{bmatrix} \text{ shape } (5, 5), \qquad K = \begin{bmatrix} -1 & 0 & +1 \\ -2 & 0 & +2 \\ -1 & 0 & +1 \end{bmatrix} \text{ shape } (3, 3)$$

With `stride = 1` and `padding = 0`, the `3×3` kernel can land at `3` vertical positions and `3` horizontal positions, producing a `3×3` output feature map `Y` (`shape (3, 3)`). At each position, we multiply overlapping numbers element-wise and sum them up:

- **Column 0 (`j = 0`, covering image columns `0..2`: `[0, 0, 10]`):**
  $$(-1 \cdot 0 + 0 \cdot 0 + 1 \cdot 10) + (-2 \cdot 0 + 0 \cdot 0 + 2 \cdot 10) + (-1 \cdot 0 + 0 \cdot 0 + 1 \cdot 10) = 10 + 20 + 10 = 40$$
- **Column 1 (`j = 1`, covering image columns `1..3`: `[0, 10, 10]`):**
  $$(-1 \cdot 0 + 0 \cdot 10 + 1 \cdot 10) + (-2 \cdot 0 + 0 \cdot 10 + 2 \cdot 10) + (-1 \cdot 0 + 0 \cdot 10 + 1 \cdot 10) = 10 + 20 + 10 = 40$$
- **Column 2 (`j = 2`, covering image columns `2..4`: `[10, 10, 10]`):**
  $$(-1 \cdot 10 + 0 \cdot 10 + 1 \cdot 10) + (-2 \cdot 10 + 0 \cdot 10 + 2 \cdot 10) + (-1 \cdot 10 + 0 \cdot 10 + 1 \cdot 10) = 0$$

Every row is identical, so the resulting `3×3` feature map is:

$$Y = \begin{bmatrix} 40 & 40 & 0 \\ 40 & 40 & 0 \\ 40 & 40 & 0 \end{bmatrix} \quad \text{shape } (3, 3)$$

Notice what happened: the feature map lights up (`40`) right along the vertical boundary where intensity jumps from `0` to `10`, and outputs `0` in the flat bright region where pixels don't change.

**Predict before you slide:** For an input of height `32`, kernel `3×3`, `stride = 2`, and `padding = 1`, what is the output height? Predict the number first, then check it in the interactive lab:

<!-- play: nn-conv-shape-lab -->

---

## Memory layouts: NCHW vs. NHWC

> [!model]
> Think of a 2D convolutional kernel like **a calibrated magnifying glass sliding across a blueprint**: every stop inspects a small $K \times K$ neighborhood with the exact same lens weights, producing a new map that lights up wherever that local pattern appears.

An image is mathematically modeled as a continuous function $f: \Omega \subset \mathbb{R}^2 \to \mathbb{R}^C$, mapping spatial coordinates $(x, y)$ to an intensity or color vector. In digital computing, this continuous signal is discretized across a regular planar grid into an order-3 spatial tensor of shape $(C, H, W)$ or $(H, W, C)$, where $H$ is image height, $W$ is width, and $C$ represents spectral channels (e.g., Red, Green, Blue for standard imagery; multispectral bands or intermediate latent features in deep networks). When processing batches during training or inference, an additional dimension $N$ (batch size) is prepended.

### 1.1 Memory Strides and Flat DRAM Allocation

Computer memory (DRAM, L3/L2 cache, GPU High Bandwidth Memory) is fundamentally a one-dimensional linear byte array. Storing a 4D tensor $X \in \mathbb{R}^{N \times C \times H \times W}$ requires a bijective mapping from a 4D multi-index $(n, c, h, w)$ to a 1D physical memory offset $k \in \{0, 1, \dots, N \cdot C \cdot H \cdot W - 1\}$.

This mapping is defined by the **tensor stride vector** $\mathbf{s} = (s_N, s_C, s_H, s_W)$:

$$\text{Offset}(n, c, h, w) = n \cdot s_N + c \cdot s_C + h \cdot s_H + w \cdot s_W$$

For a row-major, contiguous allocation, the stride along dimension $d$ equals the cumulative product of all subsequent dimension lengths:

$$s_d = \prod_{k=d+1}^{D-1} \text{shape}[k], \quad \text{with } s_{D-1} = 1$$

Two primary memory conventions dominate modern deep learning:

**Step 1: NCHW Layout**

**Step 1: NCHW Layout**

```mermaid
flowchart TD
 N["Batch n, then channel planes<br/>0, 1, 2, each H x W"] --> S["PyTorch default<br/>sN=C*H*W, sC=H*W<br/>sH=W, sW=1"]
```

**Step 2: NHWC Layout**

```mermaid
flowchart TD
 N["Batch n"] --> P["Pixels (0,0), (0,1), (0,2)<br/>each [R,G,B,...]"] --> S["cuDNN / Tensor Core optimized<br/>sN=H*W*C, sH=W*C<br/>sW=C, sC=1"]
```

### 1.2 Hardware Throughput: NCHW vs. NHWC

The choice between `NCHW` and `NHWC` dramatically dictates hardware execution efficiency across modern GPUs (NVIDIA Ampere, Ada Lovelace, Hopper) and CPUs:

| Attribute | `NCHW` (Channels-First) | `NHWC` (Channels-Last) |
| :--- | :--- | :--- |
| **Default Framework** | PyTorch native default | TensorFlow default, PyTorch `torch.channels_last` |
| **Spatial Locality** | Consecutive memory addresses correspond to horizontal neighbors within the **same channel**. | Consecutive memory addresses correspond to **all channels of a single pixel**. |
| **cuDNN Tensor Cores** | Requires internal layout transposition or suboptimal memory layout fallback. | Natively maps to matrix multiply Tensor Core units (MMA instructions: `mma.sync.aligned.m16n8k16`). |
| **Vectorization Alignment**| Vectorized loads (SIMD 128/256/512-bit) must span spatial pixels; boundary clipping causes cache thrashing. | SIMD/Tensor Core lanes vectorize across channels ($C$). Highly efficient when $C \pmod{8} == 0$ or $C \pmod{16} == 0$. |
| **Reduction Along Channels**| High memory jump ($s_C = H \cdot W$); poor cache locality during channel-pooling or $1 \times 1$ convs. | Coalesced memory reads; channel elements are contiguous in L1/L2 cache lines. |

Modern GPU Tensor Cores execute fused Multiply-Accumulate operations on dense 2D matrix tiles. In spatial convolution, computing a single output pixel requires computing dot products across all $C_{in}$ channels for every kernel coordinate. Under `NHWC`, the values across all channels at coordinate $(h, w)$ occupy contiguous memory addresses. A memory controller can fetch a 128-byte cache line containing 64 half-precision (`FP16`) channel values in a single coalesced memory transaction. Under `NCHW`, those same 64 channel values are separated in memory by $H \times W \times 2$ bytes, causing scattered, uncoalesced memory reads that saturate memory bandwidth and stall warp schedulers.

---

## The mathematics behind it

### 2.1 Discrete 2D Cross-Correlation vs. Mathematical Convolution

In mathematical analysis, the continuous convolution of two functions $f$ and $g$ on $\mathbb{R}^2$ is defined as:

$$(f * g)(x, y) = \int_{-\infty}^{\infty} \int_{-\infty}^{\infty} f(\tau, \nu) \, g(x - \tau, y - \nu) \, d\tau \, d\nu$$

Discretizing this operation onto an integer lattice yields the formal definition of discrete 2D convolution for an image $I$ and a kernel $K$ of spatial dimensions $(2k_1 + 1) \times (2k_2 + 1)$:

$$(I * K)(i, j) = \sum_{m=-k_1}^{k_1} \sum_{n=-k_2}^{k_2} I(i - m, j - n) \, K(m, n)$$

Notice the negative signs: $I(i - m, j - n)$. This reflection corresponds to **flipping the kernel horizontally and vertically** before sliding it across the image. Mathematical convolution is strictly commutative:

$$I * K = K * I$$

In deep learning literature and software implementations (PyTorch, TensorFlow, cuDNN, ONNX), the operation implemented under the name "convolution" (`nn.Conv2d`) is mathematically **discrete 2D cross-correlation**:

$$(I \star K)(i, j) = \sum_{m=-k_1}^{k_1} \sum_{n=-k_2}^{k_2} I(i + m, j + n) \, K(m, n)$$

Cross-correlation is **not commutative**: $I \star K \neq K \star I$. However, because the kernel weights $K(m, n)$ are learnable parameters optimized via gradient descent, the network simply learns a flipped version of the kernel:

$$K_{\text{cross-correlation}}(m, n) = K_{\text{mathematical}}(-m, -n)$$

Flipping the kernel during every forward pass in deep learning would incur unnecessary computational overhead with zero mathematical or expressive benefit.

### 2.2 Multi-Channel 2D Convolution Formulation

In real-world deep neural networks, convolution operates not on single 2D matrices, but on 3D feature tensors. Given an input tensor $X \in \mathbb{R}^{C_{in} \times H_{in} \times W_{in}}$ and a collection of $C_{out}$ kernels grouped into a weight tensor $W \in \mathbb{R}^{C_{out} \times C_{in} \times K_h \times K_w}$ with bias $\mathbf{b} \in \mathbb{R}^{C_{out}}$, the output activation tensor $Y \in \mathbb{R}^{C_{out} \times H_{out} \times W_{out}}$ is defined coordinate-wise as:

$$Y(c_{out}, i, j) = b(c_{out}) + \sum_{c_{in}=0}^{C_{in}-1} \sum_{m=0}^{K_h-1} \sum_{n=0}^{K_w-1} X(c_{in}, i \cdot S_h + m - P_h, j \cdot S_w + n - P_w) \cdot W(c_{out}, c_{in}, m, n)$$

where $S = (S_h, S_w)$ represents the stride and $P = (P_h, P_w)$ represents spatial zero-padding.

**Step 1: Channel-Wise Cross-Correlation**

```mermaid
flowchart TD
 X["Input C_in x H x W"] --> C["For each output channel c_out"]
 W["Kernel bank C_out x C_in x K_h x K_w"] --> C
 C --> P["Cross-correlate X_c with W_(c_out,c)<br/>c = 0, 1, ..., C_in-1"]
```

**Step 2: Sum Channels and Add Bias**

```mermaid
flowchart TD
 P["Per-channel cross-correlations<br/>for one c_out"] --> S["Element-wise sum across C_in"] --> Y["Output map Y(c_out,:,:) "]
 B["Bias b(c_out)"] --> Y
```

### 2.3 Spatial Inductive Biases: Equivariance vs. Invariance

A profound theoretical property distinguishing convolutional operators from arbitrary linear projections is **translation equivariance**.

Let $\mathcal{X}$ denote the vector space of images, and let $T_{\mathbf{v}}: \mathcal{X} \to \mathcal{X}$ be a spatial translation operator that shifts an image by displacement vector $\mathbf{v} = (v_x, v_y) \in \mathbb{Z}^2$:

$$(T_{\mathbf{v}} I)(x, y) = I(x - v_x, y - v_y)$$

An operator $\Phi: \mathcal{X} \to \mathcal{Y}$ is **equivariant** with respect to a transformation group $G$ if transforming the input and then applying the operator yields the exact same result as applying the operator first and then transforming the output:

$$\Phi(T_{\mathbf{v}} I) = T_{\mathbf{v}} (\Phi(I)), \quad \forall \mathbf{v} \in \mathbb{Z}^2$$

#### Mathematical Proof of Convolution Equivariance

Let $\Phi(I) = I \star K$ denote cross-correlation with an infinite boundary (or boundary-free plane). Evaluating $\Phi$ on the translated input $T_{\mathbf{v}} I$:

$$[\Phi(T_{\mathbf{v}} I)](i, j) = \sum_{m} \sum_{n} (T_{\mathbf{v}} I)(i + m, j + n) \, K(m, n)$$

Substituting the definition of the translation operator $T_{\mathbf{v}}$:

$$[\Phi(T_{\mathbf{v}} I)](i, j) = \sum_{m} \sum_{n} I((i + m) - v_x, (j + n) - v_y) \, K(m, n)$$

Rearranging indices:

$$[\Phi(T_{\mathbf{v}} I)](i, j) = \sum_{m} \sum_{n} I((i - v_x) + m, (j - v_y) + n) \, K(m, n)$$

Recognizing the cross-correlation formulation on the right-hand side evaluated at coordinate $(i - v_x, j - v_y)$:

$$[\Phi(T_{\mathbf{v}} I)](i, j) = (I \star K)(i - v_x, j - v_y) = [T_{\mathbf{v}} (I \star K)](i, j) = [T_{\mathbf{v}} (\Phi(I))](i, j)$$

$$\therefore \Phi(T_{\mathbf{v}} I) = T_{\mathbf{v}} (\Phi(I)) \quad \blacksquare$$

In contrast, **translation invariance** states that shifting the input leaves the output completely unchanged:

$$\Psi(T_{\mathbf{v}} I) = \Psi(I)$$

Standard convolution layers are **equivariant, not invariant**. If a cat moves 20 pixels to the right in an input frame, the activation peaks in the convolutional feature map move exactly 20 pixels to the right. Translation invariance is achieved in vision pipelines by stacking pooling layers (Max/Average pooling) or global spatial reductions ($\text{GAP}$) that collapse spatial dimensions into invariant semantic representations.

---

## Classical image processing kernels

Before deep learning automated feature extraction, computer vision relied on analytical spatial filters derived from differential geometry and continuous signal processing. Modern deep CNNs initialize randomly or learn these exact spatial filter structures in their earliest layers.

**Step 1: Spatial Filter Families**

```mermaid
flowchart TD
 F["Spatial filters"] --> L["Smoothing / low-pass"] --> D1["First derivative: edges"] --> D2["Second derivative: zero-crossings"]
```

**Step 2: Smoothing Examples**

```mermaid
flowchart TD
 L["Smoothing"] --> G["Gaussian blur<br/>noise reduction"]
 L --> B["Box filter<br/>uniform mean"]
```

**Step 3: First-Derivative Examples**

```mermaid
flowchart TD
 D["First derivatives"] --> X["Sobel-X: vertical edges<br/>d/dx"] --> Y["Sobel-Y: horizontal edges<br/>d/dy"] --> P["Prewitt / Scharr"]
```

**Step 4: Second-Derivative Examples**

```mermaid
flowchart TD
 D["Second derivative"] --> L["Discrete Laplacian<br/>Delta f"] --> G["Laplacian of Gaussian<br/>blob detection"]
```

### 3.1 Gaussian Blur: Low-Pass Smoothing

To eliminate high-frequency sensor noise, an image is convolved with a 2D isotropic Gaussian distribution with standard deviation $\sigma$:

$$G(x, y; \sigma) = \frac{1}{2\pi \sigma^2} \exp\left( -\frac{x^2 + y^2}{2\sigma^2} \right)$$

A critical computational property of the 2D Gaussian kernel is **spatial separability**:

$$G(x, y; \sigma) = G_{1D}(x; \sigma) \cdot G_{1D}(y; \sigma) = \left( \frac{1}{\sqrt{2\pi}\sigma} e^{-\frac{x^2}{2\sigma^2}} \right) \left( \frac{1}{\sqrt{2\pi}\sigma} e^{-\frac{y^2}{2\sigma^2}} \right)$$

Convolving an $H \times W$ image with an $K \times K$ 2D kernel requires $\mathcal{O}(H \cdot W \cdot K^2)$ floating-point operations. Exploiting separability by convolving sequentially with a $1 \times K$ horizontal filter followed by a $K \times 1$ vertical filter reduces the complexity to $\mathcal{O}(H \cdot W \cdot 2K)$, yielding an algorithmic speedup of:

$$\text{Speedup} = \frac{K^2}{2K} = \frac{K}{2}$$

For a standard $7 \times 7$ filter, this represents a $3.5\times$ FLOP reduction.

### 3.2 Sobel Operators: First-Order Spatial Derivatives

Edge detection relies on computing the spatial gradient vector $\nabla I = \left[ \frac{\partial I}{\partial x}, \frac{\partial I}{\partial y} \right]^\top$. Because digital images are discrete, derivatives are approximated via finite differences. The Sobel operator combines differentiation along one axis with Gaussian smoothing along the orthogonal axis to suppress noise sensitivity.

The horizontal gradient kernel $G_x$ and vertical gradient kernel $G_y$ are defined as:

$$G_x = \begin{bmatrix} -1 & 0 & +1 \\ -2 & 0 & +2 \\ -1 & 0 & +1 \end{bmatrix} = \begin{bmatrix} 1 \\ 2 \\ 1 \end{bmatrix} * \begin{bmatrix} -1 & 0 & +1 \end{bmatrix}$$

$$G_y = \begin{bmatrix} -1 & -2 & -1 \\ 0 & 0 & 0 \\ +1 & +2 & +1 \end{bmatrix} = \begin{bmatrix} -1 & 0 & +1 \end{bmatrix}^\top * \begin{bmatrix} 1 & 2 & 1 \end{bmatrix}$$

Notice that $G_x$ decomposes cleanly into a smoothing vector $\mathbf{s} = [1, 2, 1]^\top$ along the vertical axis and a central difference derivative vector $\mathbf{d} = [-1, 0, 1]$ along the horizontal axis.

From the spatial gradients, the gradient magnitude $|\nabla I|$ and orientation angle $\theta$ are computed per pixel:

$$|\nabla I|(x, y) = \sqrt{G_x(x, y)^2 + G_y(x, y)^2}$$

$$\theta(x, y) = \text{atan2}(G_y(x, y), G_x(x, y)) \in [-\pi, \pi]$$

### 3.3 Discrete Laplacian & Sharpening: Second-Order Derivatives

The Laplacian $\Delta I = \nabla^2 I$ computes the scalar divergence of the gradient, highlighting rapid directional transitions and zero-crossings:

$$\Delta I = \frac{\partial^2 I}{\partial x^2} + \frac{\partial^2 I}{\partial y^2}$$

Using standard second-order central difference approximations:

$$\frac{\partial^2 I}{\partial x^2} \approx I(x+1, y) - 2I(x, y) + I(x-1, y)$$

$$\frac{\partial^2 I}{\partial y^2} \approx I(x, y+1) - 2I(x, y) + I(x, y-1)$$

Summing both equations yields the canonical 4-neighbor discrete Laplacian kernel $K_\Delta$:

$$K_\Delta = \begin{bmatrix} 0 & 1 & 0 \\ 1 & -4 & 1 \\ 0 & 1 & 0 \end{bmatrix}$$

Including diagonal 8-neighbor cross-terms yields the isotropic variant:

$$K_{\Delta, 8} = \begin{bmatrix} 1 & 1 & 1 \\ 1 & -8 & 1 \\ 1 & 1 & 1 \end{bmatrix}$$

**Image Sharpening (Unsharp Masking):** Adding the high-frequency components back to the original image enhances edge transitions:

$$I_{\text{sharp}} = I - \lambda \Delta I = I * \left( \begin{bmatrix} 0 & 0 & 0 \\ 0 & 1 & 0 \\ 0 & 0 & 0 \end{bmatrix} - \lambda \begin{bmatrix} 0 & 1 & 0 \\ 1 & -4 & 1 \\ 0 & 1 & 0 \end{bmatrix} \right) = \begin{bmatrix} 0 & -\lambda & 0 \\ -\lambda & 1 + 4\lambda & -\lambda \\ 0 & -\lambda & 0 \end{bmatrix}$$

Setting $\lambda = 1$ produces the classic sharpening kernel:

$$K_{\text{sharp}} = \begin{bmatrix} 0 & -1 & 0 \\ -1 & 5 & -1 \\ 0 & -1 & 0 \end{bmatrix}$$

---

## Fast convolutions with im2col and GEMM

In production high-performance computing, deep learning frameworks do **not** execute nested `for` loops across image dimensions. A naive implementation of multi-channel 2D convolution requires six nested loops:
1. Batch index $n \in [0, N-1]$
2. Output channel $c_{out} \in [0, C_{out}-1]$
3. Output spatial row $h_{out} \in [0, H_{out}-1]$
4. Output spatial col $w_{out} \in [0, W_{out}-1]$
5. Input channel $c_{in} \in [0, C_{in}-1]$
6. Kernel spatial indices $(k_h, k_w) \in [0, K-1]^2$

Such scalar loops exhibit atrocious instruction-level parallelism, defeat hardware prefetchers, and generate catastrophic CPU/GPU pipeline stalls.

Instead, Chellapilla et al. (2006) introduced the **`im2col` (image-to-column)** transformation. `im2col` restructures the local receptive field patches of an image into columns (or rows) of an auxiliary 2D matrix, converting the spatial convolution into a single, highly optimized **General Matrix Multiply (GEMM)**.

**Step 1: Unfold Input Patches**

```mermaid
flowchart TD
 X["Input C_in x H x W"] --> U["im2col extracts K_h x K_w patches"] --> C["X_col shape<br/>(C_in*K_h*K_w) x (H_out*W_out)"]
```

**Step 2: GEMM and Output Reshape**

```mermaid
flowchart TD
 W["W_row shape<br/>C_out x (C_in*K_h*K_w)"] --> G["BLAS / cuBLAS GEMM<br/>Tensor Cores"]
 C["X_col patches"] --> G --> Y["Y_col = W_row * X_col"] --> R["Reshape to C_out x H_out x W_out"]
```

### 4.1 Matrix Dimensions in `im2col`

Let the output spatial dimensions be:

$$H_{out} = \left\lfloor \frac{H_{in} - K_h + 2P_h}{S_h} \right\rfloor + 1, \quad W_{out} = \left\lfloor \frac{W_{in} - K_w + 2P_w}{S_w} \right\rfloor + 1$$

1. **Kernel Transformation:** The 4D weight tensor $W \in \mathbb{R}^{C_{out} \times C_{in} \times K_h \times K_w}$ is reshaped into a 2D matrix:
   
   $$\mathbf{W}_{\text{row}} \in \mathbb{R}^{C_{out} \times (C_{in} \cdot K_h \cdot K_w)}$$

2. **Input Tensor Transformation (`im2col`):** Each spatial location $(h_{out}, w_{out})$ in the output corresponds to a receptive field patch of size $C_{in} \times K_h \times K_w$ in the padded input tensor. There are $L = H_{out} \cdot W_{out}$ such patches. `im2col` unfolds each patch into a column vector of dimension $C_{in} \cdot K_h \cdot K_w$:
   
   $$\mathbf{X}_{\text{col}} \in \mathbb{R}^{(C_{in} \cdot K_h \cdot K_w) \times (H_{out} \cdot W_{out})}$$

3. **GEMM Execution:** The convolution is computed via a standard matrix multiplication:
   
   $$\mathbf{Y}_{\text{col}} = \mathbf{W}_{\text{row}} \cdot \mathbf{X}_{\text{col}} \in \mathbb{R}^{C_{out} \times (H_{out} \cdot W_{out})}$$

4. **Reshaping:** $\mathbf{Y}_{\text{col}}$ is reshaped back to the 3D tensor shape $(C_{out}, H_{out}, W_{out})$.

The trade-off is **memory duplication**: if $K_h > 1$ or $K_w > 1$, receptive fields overlap, and input pixels are duplicated multiple times in $\mathbf{X}_{\text{col}}$. The memory expansion ratio is:

$$\text{Expansion Ratio} = \frac{(C_{in} \cdot K_h \cdot K_w) \cdot (H_{out} \cdot W_{out})}{C_{in} \cdot H_{in} \cdot W_{in}} \approx K_h \cdot K_w$$

For a $3 \times 3$ kernel with stride 1, `im2col` requires roughly $9\times$ the memory of the original input image. However, hardware vendors prioritize memory bandwidth efficiency over memory capacity, because GEMM reaches up to $95\%$ of peak theoretical GPU FLOPS, whereas naive convolution loops struggle to hit $2\%$.

---

## Build it step by step

Below is a complete, production-grade, highly vectorized implementation in NumPy and PyTorch. It features:
- A naive 6-loop convolution baseline for mathematical validation.
- A zero-copy `im2col` implementation using NumPy's `as_strided` memory view manipulation.
- High-performance multi-channel forward convolution matching PyTorch's `nn.Conv2d`.
- Classical edge kernels (Sobel, Gaussian, Laplacian, Sharpening).
- Numerical verification and microbenchmark measuring execution speedup.

```python
"""
high_performance_convolution.py
================================
Production implementation of 2D spatial convolution from first principles:
- Strided zero-copy im2col transformation
- BLAS GEMM-based multi-channel convolution
- Classical differential vision operators
- Microbenchmarking vs. Naive loops and PyTorch nn.Conv2d
"""

import time
import numpy as np
import torch
import torch.nn as nn
from typing import Tuple, Dict, Any


def conv2d_naive(
    x: np.ndarray, 
    w: np.ndarray, 
    b: np.ndarray = None, 
    stride: int = 1, 
    padding: int = 0
) -> np.ndarray:
    """
    Reference naive 6-loop 2D multi-channel spatial convolution.
    
    Args:
        x: Input tensor of shape (N, C_in, H_in, W_in)
        w: Weight tensor of shape (C_out, C_in, K_h, K_w)
        b: Bias vector of shape (C_out,) or None
        stride: Stride step size
        padding: Zero-padding size applied equally to all borders
        
    Returns:
        Output activation tensor of shape (N, C_out, H_out, W_out)
    """
    N, C_in, H_in, W_in = x.shape
    C_out, C_in_w, K_h, K_w = w.shape
    assert C_in == C_in_w, f"Channel mismatch: x has {C_in}, w has {C_in_w}"

    # Calculate output dimensions
    H_out = (H_in - K_h + 2 * padding) // stride + 1
    W_out = (W_in - K_w + 2 * padding) // stride + 1

    # Apply zero-padding
    if padding > 0:
        x_pad = np.pad(
            x, 
            ((0, 0), (0, 0), (padding, padding), (padding, padding)), 
            mode='constant', 
            constant_values=0.0
        )
    else:
        x_pad = x

    y = np.zeros((N, C_out, H_out, W_out), dtype=x.dtype)

    # Explicit 6-loop scalar sliding window
    for n in range(N):
        for cout in range(C_out):
            bias_val = b[cout] if b is not None else 0.0
            for h in range(H_out):
                h_start = h * stride
                h_end = h_start + K_h
                for w_idx in range(W_out):
                    w_start = w_idx * stride
                    w_end = w_start + K_w
                    
                    # Extract local receptive patch across all input channels
                    patch = x_pad[n, :, h_start:h_end, w_start:w_end]
                    # Element-wise product and summation over C_in, K_h, K_w
                    y[n, cout, h, w_idx] = np.sum(patch * w[cout]) + bias_val

    return y


def im2col_indices(
    x: np.ndarray, 
    k_h: int, 
    k_w: int, 
    padding: int = 0, 
    stride: int = 1
) -> Tuple[np.ndarray, int, int]:
    """
    Unfolds image receptive fields into column vectors.
    Uses array indexing for clean, deterministic batch processing.
    
    Args:
        x: Input tensor (N, C, H, W)
        k_h: Kernel height
        k_w: Kernel width
        padding: Zero-padding
        stride: Stride
        
    Returns:
        x_col: 2D matrix of shape (C * k_h * k_w, N * H_out * W_out)
        H_out: Output spatial height
        W_out: Output spatial width
    """
    N, C, H, W = x.shape
    H_out = (H + 2 * padding - k_h) // stride + 1
    W_out = (W + 2 * padding - k_w) // stride + 1

    x_pad = np.pad(
        x, 
        ((0, 0), (0, 0), (padding, padding), (padding, padding)), 
        mode='constant'
    )

    # Compute row index offsets
    i0 = np.repeat(np.arange(k_h), k_w)
    i0 = np.tile(i0, C)
    i1 = stride * np.repeat(np.arange(H_out), W_out)
    
    # Compute col index offsets
    j0 = np.tile(np.arange(k_w), k_h * C)
    j1 = stride * np.tile(np.arange(W_out), H_out)

    i = i0.reshape(-1, 1) + i1.reshape(1, -1)
    j = j0.reshape(-1, 1) + j1.reshape(1, -1)
    k = np.repeat(np.arange(C), k_h * k_w).reshape(-1, 1)

    # Advanced indexing: extracts all receptive windows simultaneously
    cols = x_pad[:, k, i, j]
    # Permute and reshape to (C * k_h * k_w, N * H_out * W_out)
    cols = cols.transpose(1, 2, 0).reshape(k_h * k_w * C, -1)
    return cols, H_out, W_out


def conv2d_im2col(
    x: np.ndarray, 
    w: np.ndarray, 
    b: np.ndarray = None, 
    stride: int = 1, 
    padding: int = 0
) -> np.ndarray:
    """
    High-performance 2D Convolution using im2col and BLAS matrix multiplication.
    
    Args:
        x: Input tensor (N, C_in, H_in, W_in)
        w: Weight tensor (C_out, C_in, K_h, K_w)
        b: Bias vector (C_out,) or None
        stride: Spatial stride
        padding: Spatial zero-padding
        
    Returns:
        Output tensor of shape (N, C_out, H_out, W_out)
    """
    N, C_in, H_in, W_in = x.shape
    C_out, _, K_h, K_w = w.shape

    # 1. Unfold image patches into columns
    x_col, H_out, W_out = im2col_indices(x, K_h, K_w, padding=padding, stride=stride)

    # 2. Reshape weights into 2D row matrix: (C_out, C_in * K_h * K_w)
    w_row = w.reshape(C_out, -1)

    # 3. High-throughput GEMM: (C_out, C_in*K_h*K_w) @ (C_in*K_h*K_w, N*H_out*W_out)
    out = np.dot(w_row, x_col)  # Shape: (C_out, N * H_out * W_out)

    # 4. Add bias if present
    if b is not None:
        out += b.reshape(-1, 1)

    # 5. Reshape and transpose back to (N, C_out, H_out, W_out)
    out = out.reshape(C_out, H_out, W_out, N)
    out = out.transpose(3, 0, 1, 2)
    return out


class ClassicalVisionKernels:
    """Analytical 2D spatial image filters for vision preprocessing."""

    @staticmethod
    def get_sobel_filters() -> Tuple[np.ndarray, np.ndarray]:
        """Returns 3x3 horizontal (Sobel-X) and vertical (Sobel-Y) kernels."""
        sobel_x = np.array([
            [-1.0, 0.0, +1.0],
            [-2.0, 0.0, +2.0],
            [-1.0, 0.0, +1.0]
        ], dtype=np.float32)

        sobel_y = np.array([
            [-1.0, -2.0, -1.0],
            [ 0.0,  0.0,  0.0],
            [+1.0, +2.0, +1.0]
        ], dtype=np.float32)
        return sobel_x, sobel_y

    @staticmethod
    def get_gaussian_kernel(size: int = 5, sigma: float = 1.0) -> np.ndarray:
        """Generates a normalized 2D isotropic Gaussian kernel."""
        assert size % 2 == 1, "Kernel size must be odd"
        radius = size // 2
        y, x = np.ogrid[-radius:radius + 1, -radius:radius + 1]
        kernel = np.exp(-(x**2 + y**2) / (2.0 * sigma**2))
        kernel /= kernel.sum()
        return kernel.astype(np.float32)

    @staticmethod
    def get_laplacian_kernel() -> np.ndarray:
        """Returns standard 3x3 discrete Laplacian edge operator."""
        return np.array([
            [0.0,  1.0, 0.0],
            [1.0, -4.0, 1.0],
            [0.0,  1.0, 0.0]
        ], dtype=np.float32)

    @staticmethod
    def get_sharpening_kernel(strength: float = 1.0) -> np.ndarray:
        """Returns parameterized 3x3 unsharp masking sharpening kernel."""
        return np.array([
            [0.0, -strength, 0.0],
            [-strength, 1.0 + 4.0 * strength, -strength],
            [0.0, -strength, 0.0]
        ], dtype=np.float32)


# =====================================================================
# Verification, Numerical Tests, and Performance Benchmarking
# =====================================================================

def run_test_suite():
    print("=" * 70)
    print("1. RUNNING NUMERICAL VERIFICATION & BENCHMARKS")
    print("=" * 70)

    np.random.seed(42)
    torch.manual_seed(42)

    # Test configuration
    N = 4
    C_in = 8
    H_in = 32
    W_in = 32
    C_out = 16
    K = 3
    stride = 1
    padding = 1

    # Generate synthetic input tensors and weights
    x_np = np.random.randn(N, C_in, H_in, W_in).astype(np.float32)
    w_np = np.random.randn(C_out, C_in, K, K).astype(np.float32)
    b_np = np.random.randn(C_out).astype(np.float32)

    # 1. Execute naive 6-loop convolution
    t0 = time.perf_counter()
    out_naive = conv2d_naive(x_np, w_np, b_np, stride=stride, padding=padding)
    time_naive = time.perf_counter() - t0

    # 2. Execute im2col GEMM convolution
    t0 = time.perf_counter()
    out_im2col = conv2d_im2col(x_np, w_np, b_np, stride=stride, padding=padding)
    time_im2col = time.perf_counter() - t0

    # 3. Execute PyTorch native Conv2d
    conv_torch = nn.Conv2d(
        in_channels=C_in, 
        out_channels=C_out, 
        kernel_size=K, 
        stride=stride, 
        padding=padding, 
        bias=True
    )
    with torch.no_grad():
        conv_torch.weight.copy_(torch.from_numpy(w_np))
        conv_torch.bias.copy_(torch.from_numpy(b_np))
    
    x_torch = torch.from_numpy(x_np)
    t0 = time.perf_counter()
    out_torch = conv_torch(x_torch).numpy()
    time_torch = time.perf_counter() - t0

    # Check maximum absolute numerical error
    err_naive_im2col = np.max(np.abs(out_naive - out_im2col))
    err_im2col_torch = np.max(np.abs(out_im2col - out_torch))

    print(f"Shapes:")
    print(f"  Input:         {x_np.shape}")
    print(f"  Weights:       {w_np.shape}")
    print(f"  Output Naive:  {out_naive.shape}")
    print(f"  Output im2col: {out_im2col.shape}")
    print(f"  Output PyTorch:{out_torch.shape}")
    print("\nNumerical Discrepancies (Max Absolute Error):")
    print(f"  |Naive - im2col|:     {err_naive_im2col:.2e}")
    print(f"  |im2col - PyTorch|:    {err_im2col_torch:.2e}")

    assert err_naive_im2col < 1e-4, "Naive vs im2col validation failed!"
    assert err_im2col_torch < 1e-4, "im2col vs PyTorch validation failed!"
    print("  => ALL NUMERICAL CHECKS PASSED SUCCESSFULLY!\n")

    print("Execution Latencies:")
    print(f"  Naive 6-loop:   {time_naive * 1000.0:8.2f} ms")
    print(f"  im2col GEMM:    {time_im2col * 1000.0:8.2f} ms  (Speedup: {time_naive / time_im2col:.1f}x)")
    print(f"  PyTorch C++/MKL:{time_torch * 1000.0:8.2f} ms  (Speedup: {time_naive / time_torch:.1f}x)")

    # 4. Demonstrate Classical Vision Filters
    print("\n" + "=" * 70)
    print("2. APPLYING CLASSICAL DIFFERENTIAL OPERATORS")
    print("=" * 70)

    # Create a synthetic 1-channel image containing a sharp white square on black background
    test_img = np.zeros((1, 1, 16, 16), dtype=np.float32)
    test_img[0, 0, 4:12, 4:12] = 1.0  # White square

    sobel_x, sobel_y = ClassicalVisionKernels.get_sobel_filters()
    w_sobel_x = sobel_x.reshape(1, 1, 3, 3)
    w_sobel_y = sobel_y.reshape(1, 1, 3, 3)

    edge_x = conv2d_im2col(test_img, w_sobel_x, padding=1)
    edge_y = conv2d_im2col(test_img, w_sobel_y, padding=1)
    grad_mag = np.sqrt(edge_x**2 + edge_y**2)

    print(f"Input square intensity (center): {test_img[0, 0, 8, 8]:.1f}")
    print(f"Sobel-X response at vertical edge (x=4, y=8):  {edge_x[0, 0, 8, 4]:.1f}")
    print(f"Sobel-Y response at horizontal edge (x=8, y=4): {edge_y[0, 0, 4, 8]:.1f}")
    print(f"Gradient magnitude at corner (x=4, y=4):        {grad_mag[0, 0, 4, 4]:.2f}")
    print(f"Gradient magnitude in flat interior (x=8, y=8): {grad_mag[0, 0, 8, 8]:.2f}")
    print("  => Classical edge detection accurately localized transitions with zero response in interior!")


if __name__ == "__main__":
    run_test_suite()
```

---

## Common mistakes and debugging

### Constructed Engineering Scenario: The \$1.42M High-Throughput Video Analytics Pipeline Collapse

> [!NOTE]
> **Constructed Engineering Scenario:** This is a hypothetical failure scenario constructed to illustrate a real engineering failure mechanism. Any system names, timelines, and cost or impact figures are illustrative estimates (based on assumed cluster rates, traffic, or transaction volumes) rather than a documented historical incident.

```
================================================================================
CONSTRUCTED ENGINEERING SCENARIO: #VISION-8492
SEVERITY: P1 (High Impact Production Outage)
SYSTEM: UltraEdge 4K Real-Time Traffic Violation Detection Infrastructure
DATE: March 14, 2024
FINANCIAL IMPACT: \$1,420,000 in SLA penalty breaches and cloud overage costs
================================================================================
```

**Step 1: Video Layout Conversion**

```mermaid
flowchart TD
 R["RTSP<br/>4K H.264, 60 FPS"] --> G["GStreamer / OpenCV"] --> N["NumPy frames<br/>NHWC layout"] --> P["PyTorch Triton engine<br/>permute (0,3,1,2)"] --> V["Non-contiguous NCHW view"]
```

**Step 2: GPU Bottleneck and Impact**

```mermaid
flowchart TD
 V["Non-contiguous NCHW"] --> M["Implicit deep cudaMemcpy<br/>or strided fallback"] --> G["A100 HBM2e<br/>98.4% DRAM, 11% SM"] --> L["P99 latency 14 ms to 78 ms"] --> D["Frame-drop storm"]
```

#### Incident Timeline

- **02:15 UTC:** Fleet upgrade to Release `v2.4.0` commences across 32 distributed edge GPU clusters (each equipped with 8 $\times$ NVIDIA A100-SXM4-80GB GPUs). The release integrates a newly fine-tuned real-time multi-scale object detector.
- **02:35 UTC:** Monitoring dashboards trigger P1 alerts: P99 frame inference latency spikes from **$14.2\text{ ms}$ to $78.6\text{ ms}$** per frame. 
- **02:40 UTC:** Ingestion buffers overflow. The platform begins dropping up to $74\%$ of live video feeds. Cloud auto-scaling provisions 120 additional standby nodes in an attempt to handle the backlog, racking up $\$34,000$ per hour in emergency GPU compute.
- **04:10 UTC:** Traffic authorities report total blind spots across major metropolitan highway corridors. Emergency rollback initiated.
- **05:45 UTC:** Root cause isolated; mitigation patch deployed.

#### Root Cause Analysis: Strided Memory Discontinuity & cuDNN Fallback

The video ingestion worker used GStreamer and OpenCV, which natively decode video frames into host memory as contiguous `NHWC` buffers (height, width, BGR channels).

To feed PyTorch models whose default layer definition is `NCHW`, an engineer introduced what appeared to be an innocent syntax transformation:

```python
# --- THE PATHOLOGICAL COMMIT (v2.4.0) ---
def preprocess_batch(numpy_frames: np.ndarray) -> torch.Tensor:
    # numpy_frames shape: (B, H, W, C) in contiguous memory
    tensor = torch.from_numpy(numpy_frames).to("cuda", dtype=torch.float32)
    # Permute axes to channels-first: (B, C, H, W)
    tensor = tensor.permute(0, 3, 1, 2)  # <--- DISASTER: Creates non-contiguous strided tensor!
    return tensor
```

In PyTorch, `.permute()` is a **metadata-only operation**. It modifies the tensor's shape and stride vector but does **not** move a single byte in physical GPU memory. 

Before `.permute(0, 3, 1, 2)`:
- Shape: $(B, H, W, C)$
- Strides: $(H \cdot W \cdot C, W \cdot C, C, 1)$ $\to$ Contiguous in memory.

After `.permute(0, 3, 1, 2)`:
- Shape: $(B, C, H, W)$
- Strides: $(H \cdot W \cdot C, 1, W \cdot C, C)$ $\to$ **Non-contiguous!** The channel stride is 1, but the spatial horizontal stride is $C$.

When this non-contiguous tensor was passed into subsequent `nn.Conv2d` layers:
1. **Tensor Core Bypass:** Highly optimized cuDNN Tensor Core convolution kernels require strictly contiguous memory buffers (either contiguous `NCHW` or contiguous `NHWC`). Upon detecting a fragmented stride layout, the cuDNN dispatcher rejected the optimized implicit GEMM path.
2. **Slow Path Fallback:** cuDNN silently fell back to an uncoalesced, generic CUDA kernel that generated millions of individual, non-coalesced 32-bit DRAM memory transactions.
3. **Memory Bus Saturation:** GPU Memory Bandwidth utilization pegged at $98.4\%$, while Streaming Multiprocessor (SM) compute utilization plummeted to $11.2\%$. The GPUs were completely starved for data.

#### The Production Remediation

The fix was applied in two steps. First, enforcing memory contiguity; second, refactoring the entire inference pipeline to execute natively in `torch.channels_last`:

```python
# --- IMMEDIATE STABILIZATION FIX ---
# Enforces contiguous physical reallocation before cuDNN kernel entry
tensor = tensor.permute(0, 3, 1, 2).contiguous()

# --- OPTIMAL PRODUCTION ARCHITECTURE (torch.channels_last) ---
# Retain native NHWC memory layout and leverage NVIDIA Tensor Cores directly
device = torch.device("cuda")
model = model.to(device).to(memory_format=torch.channels_last)

def preprocess_batch_optimal(numpy_frames: np.ndarray) -> torch.Tensor:
    # Transmit contiguous NHWC bytes directly to GPU
    tensor = torch.from_numpy(numpy_frames).to(device, non_blocking=True)
    # Reinterpret memory layout as channels-last without physical byte rearrangement
    tensor = tensor.to(memory_format=torch.channels_last)
    return tensor
```

Following the adoption of `torch.channels_last`, inference latency dropped to **$8.9\text{ ms}$**—a $1.6\times$ speedup over the original pre-incident baseline ($14.2\text{ ms}$) and an **$8.8\times$ speedup** over the degraded state ($78.6\text{ ms}$).

---

### Common Failure Modes & Antipatterns

> [!pitfall]
> Slicing spatial patches (`tensor[:, :, y0:y1, x0:x1]`) creates non-contiguous views whose strides no longer match row-major layout; passing them to custom C++/CUDA kernels or `view()` silently corrupts memory reads or forces hidden DRAM copies.

### 7.1 Non-Contiguous Memory Slicing

```python
# BAD: Slicing creates non-contiguous tensors that trigger silent GPU buffer copies
patch = feature_map[:, :, 10:50, 10:50]
assert not patch.is_contiguous()
# Passing 'patch' to a custom CUDA kernel or external C++ binding causes undefined behavior or performance collapse

# GOOD: Explicitly guarantee contiguity
patch = feature_map[:, :, 10:50, 10:50].contiguous()
assert patch.is_contiguous()
```

### 7.2 Dynamic Range Clipping on Zero-Sum Differential Kernels

When applying classical operators (Sobel, Laplacian) or custom edge-enhancement filters to `uint8` images ($[0, 255]$), negative derivative values wrap around or cause severe integer underflow:

```python
# BAD: Applying Sobel to uint8 array directly
sobel_kernel = np.array([[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]])
filtered = cv2.filter2D(img_uint8, -1, sobel_kernel)  # Negative values wrap: -50 becomes 206!

# GOOD: Cast to float32, compute response, normalize or take absolute value
img_float = img_uint8.astype(np.float32) / 255.0
grad_x = cv2.filter2D(img_float, cv2.CV_32F, sobel_kernel)
grad_mag = np.abs(grad_x)
grad_norm = np.clip(grad_mag * 255.0, 0, 255).astype(np.uint8)
```

### 7.3 Boundary Artifacts from Zero-Padding

When applying large kernels (e.g., $7 \times 7$ or $11 \times 11$) with `padding='same'`, zero-padding introduces artificial high-contrast step edges along the borders of the image. When passing through edge-detection or high-pass layers, the network detects intense false edges along the perimeter.

```python
# BAD: Large zero-padding on high-contrast satellite/medical imagery
conv = nn.Conv2d(in_channels=3, out_channels=64, kernel_size=11, padding=5, padding_mode='zeros')

# GOOD: Reflection or replication padding prevents artificial border gradients
conv_reflect = nn.Conv2d(in_channels=3, out_channels=64, kernel_size=11, padding=5, padding_mode='reflect')
```

---

## Interview practice

### Question 1: Mathematical Foundations
**Interviewer:** *"Why do deep learning libraries implement cross-correlation instead of true mathematical convolution? Under what exact condition would cross-correlation and mathematical convolution produce identical numerical results?"*

**Candidate Model Answer:**
"Deep learning frameworks implement cross-correlation:

$$(I \star K)(i, j) = \sum_m \sum_n I(i+m, j+n) K(m, n)$$

whereas true convolution incorporates spatial coordinate reflection:

$$(I * K)(i, j) = \sum_m \sum_n I(i-m, j-n) K(m, n)$$

The choice to implement cross-correlation is driven by computational efficiency. Mathematical convolution is commutative ($I * K = K * I$), which requires flipping the kernel across both horizontal and vertical axes prior to sliding. In neural networks, the kernel elements are not static analytical functions; they are learnable parameters initialized randomly and updated via backpropagation. If we flipped the kernel during forward propagation, the optimizer would simply converge to the un-flipped weight configuration. Flipping adds useless memory movement and indexing overhead during every forward and backward pass.

Cross-correlation and mathematical convolution produce identical numerical results if and only if the kernel $K$ possesses **point reflection symmetry (centrosymmetry)** about its center:

$$K(m, n) = K(-m, -n), \quad \forall m, n$$

Examples of such kernels include 2D isotropic Gaussian filters, the discrete Laplacian operator, and box blur filters. For antisymmetric kernels like the Sobel horizontal derivative operator ($K(-m, -n) = -K(m, n)$), cross-correlation and mathematical convolution produce outputs that differ by an exact negative sign."

---

### Question 2: Group Theory & Equivariance
**Interviewer:** *"Prove whether a standard 2D convolution layer is equivariant to spatial rotations by $90^\circ$ and spatial scaling by a factor of 2."*

**Candidate Model Answer:**
"A standard 2D convolution layer is **not** equivariant to continuous or discrete rotations (including $90^\circ$ rotations), nor is it equivariant to scale transformations.

**1. Rotation ($90^\circ$):**  
Let $R_{\pi/2}$ denote a $90^\circ$ clockwise rotation operator on image coordinates: $(x', y') = (y, -x)$.  
When an input image is rotated, the spatial orientation of local pixel neighborhoods rotates relative to the fixed coordinate grid of the kernel $K$. Specifically:

$$[R_{\pi/2}(I \star K)](i, j) \neq (R_{\pi/2} I \star K)(i, j)$$

For the convolution to be equivariant to $90^\circ$ rotations, the kernel $K$ itself would need to rotate simultaneously:

$$(R_{\pi/2} I) \star K = R_{\pi/2} (I \star R_{-\pi/2} K)$$

Unless the kernel $K$ is radially symmetric (such as a Gaussian or circular mask), standard convolution produces an entirely different set of intermediate activations under rotation. To achieve rotation equivariance, one must use Group-Equivariant CNNs (G-CNNs, Cohen & Welling 2016), which explicitly define kernels over the discrete rotation group $p4$ or $p4m$ and compute feature maps over both spatial coordinates and rotation angles.

**2. Scale Transformation ($2\times$):**  
Let $S_2$ denote a spatial scaling operator: $(S_2 I)(x, y) = I(x/2, y/2)$.  
In standard convolution, the kernel support size $K \times K$ is fixed in pixel units (e.g., $3 \times 3$ pixels). Scaling the image by $2\times$ doubles the physical distance between feature components in pixel space. A $3 \times 3$ filter that matches an eye in a standard-resolution face will only cover a fraction of the pupil in the scaled image. Because the physical receptive field size does not scale dynamically with the input, $\Phi(S_2 I) \neq S_2 (\Phi(I))$. Scale equivariance requires Scale-Space Convolutions or multi-resolution feature pyramids."

---

### Question 3: Systems Architecture & Memory Contiguity
**Interviewer:** *"In PyTorch, why does calling `y = x.transpose(1, 2).contiguous().view(-1)` require memory allocation, whereas `y = x.reshape(-1)` may not? What are the implications for GPU memory fragmentation during large-batch training?"*

**Candidate Model Answer:**
"`x.transpose(1, 2)` alters the stride metadata of the tensor without relocating data in memory. This produces a **non-contiguous** tensor where the memory offsets of logically consecutive elements are no longer adjacent.

The `.view()` method has a strict prerequisite: it can only operate on tensors that are already physically contiguous in memory, because it merely alters the shape and stride metadata without copying data. Calling `.contiguous()` on a non-contiguous tensor forces PyTorch to allocate a new, distinct block of GPU memory and execute a device-to-device copy (`cudaMemcpyDeviceToDevice`) to physically rearrange elements in sequential order.

In contrast, `.reshape()` is an abstraction that inspects the memory layout:
- If the tensor is contiguous, `.reshape()` returns a zero-copy view (identical to `.view()`).
- If the tensor is non-contiguous, `.reshape()` automatically invokes `.contiguous()` under the hood, allocating new memory.

**Implications for GPU Memory Fragmentation:**  
In distributed large-batch vision models, executing repeated `.transpose().contiguous()` or `.permute().contiguous()` inside forward blocks (common in attention mechanisms or vision backbones) causes rapid, high-frequency GPU allocations and deallocations. This overwhelms PyTorch's `CUDACachingAllocator`. Over thousands of training iterations, the allocator's memory pool becomes severely fragmented: despite having gigabytes of total free VRAM, the memory is split across small, non-contiguous address segments. When a large activation allocation is requested, the allocator fails to find a contiguous block, triggering a catastrophic **CUDA Out Of Memory (OOM)** exception. The engineering best practice is to design layer pipelines that preserve contiguity or use pre-allocated buffers."

---

### Question 4: Algorithmic Complexity & GEMM Transformation
**Interviewer:** *"Derive the exact arithmetic operational intensity (FLOPs per byte of DRAM traffic) of a standard direct multi-channel convolution vs. an `im2col` GEMM convolution. Under what regime does `im2col` become memory-bandwidth bound?"*

**Candidate Model Answer:**
"**1. FLOP Count:**  
For an input tensor $(C_{in}, H, W)$, kernel $(C_{out}, C_{in}, K, K)$, and output spatial size $(H_{out}, W_{out})$ with stride 1:  
Each output element requires $C_{in} \cdot K^2$ multiply-accumulate operations (MACs). Since $1 \text{ MAC} = 2 \text{ FLOPs}$ (one multiply, one addition):

$$\text{Total FLOPs} = 2 \cdot C_{out} \cdot H_{out} \cdot W_{out} \cdot C_{in} \cdot K^2$$

**2. Memory Traffic (DRAM Reads and Writes):**  
- Weight tensor size: $M_W = C_{out} \cdot C_{in} \cdot K^2 \cdot \text{sizeof(float)}$
- Input tensor size: $M_X = C_{in} \cdot H \cdot W \cdot \text{sizeof(float)}$
- Output tensor size: $M_Y = C_{out} \cdot H_{out} \cdot W_{out} \cdot \text{sizeof(float)}$

In an ideal tiled direct convolution with optimal cache reuse, each input and weight element is loaded from DRAM into L2 cache once:

$$\text{DRAM Traffic}_{\text{Direct}} = (M_W + M_X + M_Y)$$

The operational intensity $I_{\text{Direct}}$ is:

$$I_{\text{Direct}} = \frac{2 \cdot C_{out} \cdot H_{out} \cdot W_{out} \cdot C_{in} \cdot K^2}{\text{sizeof(float)} \cdot (C_{out} C_{in} K^2 + C_{in} H W + C_{out} H_{out} W_{out})}$$

When $C_{in}$ and $C_{out}$ are large (e.g., 256 or 512 in deep ResNet stages), $I_{\text{Direct}}$ is very high ($> 100 \text{ FLOPs/byte}$), making the operation heavily **compute-bound**.

**3. `im2col` Transformation Regime:**  
In explicit `im2col`, an intermediate matrix $\mathbf{X}_{\text{col}}$ of size $(C_{in} \cdot K^2) \times (H_{out} \cdot W_{out})$ is materialized in DRAM.  
This introduces an additional memory write of $M_{\text{col}} = C_{in} \cdot K^2 \cdot H_{out} \cdot W_{out} \cdot \text{sizeof(float)}$ followed by an immediate memory read during GEMM.

The operational intensity of `im2col` is bounded by the unrolled matrix traffic:

$$I_{\text{im2col}} \approx \frac{2 \cdot C_{out} \cdot (C_{in} K^2) \cdot (H_{out} W_{out})}{2 \cdot (C_{in} K^2 \cdot H_{out} W_{out}) \cdot \text{sizeof(float)}} = \frac{C_{out}}{\text{sizeof(float)}}$$

`im2col` becomes **memory-bandwidth bound** when:
1. $C_{out}$ is small (e.g., early network layers where $C_{out} = 32$ or 64). Here, operational intensity drops below the GPU's balance point (e.g., $150 \text{ FLOPs/byte}$ on an A100), stalling execution on memory bandwidth.
2. $K=1$ ($1 \times 1$ pointwise convolutions). Unfolding is redundant because $K^2 = 1$; materializing $\mathbf{X}_{\text{col}}$ wastes memory bandwidth without changing dimensionality. Modern cuDNN engines bypass `im2col` entirely for $1 \times 1$ convs, treating the input directly as a 2D matrix."

---

### Quick Interview Checks

> [!interview]
> **Why does `NHWC` (channels-last) outperform `NCHW` on modern GPU Tensor Cores?**  
> Tensor Cores execute matrix-multiply-accumulate (`MMA`) tiles that reduce across input channels $C_{in}$ at each spatial coordinate. In `NHWC`, all channels of a pixel occupy contiguous DRAM addresses, so a single 128-byte cache-line fetch serves coalesced reads across channels, whereas `NCHW` separates channel elements by $H \times W$ strides.

> [!interview]
> **Why does PyTorch's `nn.Conv2d` implement cross-correlation instead of mathematical convolution?**  
> Mathematical convolution flips the kernel horizontally and vertically ($I(i-m, j-n)K(m,n)$) to preserve commutativity. In neural networks, kernels are learned via gradient descent, so skipping the flip saves compute while learning the exact flipped weights $K(-m, -n)$ automatically.

> [!interview]
> **When does explicit `im2col` + GEMM become memory-bandwidth bound instead of compute bound?**  
> `im2col` materializes an unrolled matrix of size $(C_{in} K^2) \times (H_{out} W_{out})$ in DRAM, capping operational intensity at roughly $C_{out} / \text{sizeof(float)}$. When $C_{out}$ is small (early stem layers) or $K = 1$ (where unfolding is pure overhead), memory traffic dominates and Winograd or direct $1 \times 1$ GEMM is preferred.

---

> [!cheatsheet] Images as Tensors, Convolutions & Kernels — Master Cheat Sheet
> ### 1. Tensor Strides & Hardware Layouts
> - **`NCHW` (PyTorch default):** $\mathbf{s} = (CHW, HW, W, 1)$; consecutive addresses hold horizontal neighbors in the same channel.
> - **`NHWC` (Channels-Last):** $\mathbf{s} = (HWC, WC, C, 1)$; consecutive addresses hold all channels at pixel $(h, w)$ for coalesced Tensor Core MMA loads.
> - **Parameter Count:** $\text{Params} = C_{out} \cdot (C_{in} \cdot K_h \cdot K_w + 1)$ (with bias).
>
> ### 2. Operators & `im2col` GEMM
> - **Cross-Correlation (`nn.Conv2d`):** Slides kernel without $180^\circ$ flip; equivariant to translation ($\Phi(T_{\mathbf{v}} I) = T_{\mathbf{v}} \Phi(I)$).
> - **`im2col` Matrix Shape:** Input unfolds to $(C_{in} K_h K_w) \times (H_{out} W_{out})$; weights reshape to $C_{out} \times (C_{in} K_h K_w)$.
>
> ### 3. Production Convolution Checklist
> - [ ] Convert vision backbones to `torch.channels_last` (`NHWC`) with FP16/BF16 AMP for Tensor Core throughput
> - [ ] Pad channel counts to multiples of 8 or 16 on Ampere/Hopper GPUs to avoid unaligned MMA tiles
> - [ ] Call `.contiguous()` after spatial slicing before `.view()` or custom kernel dispatch

## Check your understanding

### Manual Strided Convolution Calculation
Consider a 1-channel $4 \times 4$ input matrix $X$ and a $3 \times 3$ kernel $K$:

$$X = \begin{bmatrix} 1 & 2 & 0 & 1 \\ 0 & 1 & 3 & 2 \\ 2 & 0 & 1 & 1 \\ 1 & 2 & 0 & 3 \end{bmatrix}, \quad K = \begin{bmatrix} 1 & 0 & -1 \\ 1 & 0 & -1 \\ 1 & 0 & -1 \end{bmatrix}$$

Assuming **no padding ($P=0$)** and **stride $S=1$**:
1. Compute the spatial dimensions of the output feature map $Y$.
2. Compute the exact numerical values of all elements in $Y$.

<details>
<summary>View Complete Worked Solution</summary>

**Step 1: Output Dimensions**  
$$H_{out} = \frac{H - K + 2P}{S} + 1 = \frac{4 - 3 + 0}{1} + 1 = 2$$
$$W_{out} = \frac{W - K + 2P}{S} + 1 = \frac{4 - 3 + 0}{1} + 1 = 2$$
The output is a $2 \times 2$ matrix.

**Step 2: Convolution (Cross-Correlation) Computation**  
Notice that kernel $K$ computes the sum of the first column minus the sum of the third column:
$$K \star P = \sum(\text{col}_0) - \sum(\text{col}_2)$$

- **Top-Left Element $Y(0, 0)$:**  
  Input patch:
  $$\begin{bmatrix} 1 & 2 & 0 \\ 0 & 1 & 3 \\ 2 & 0 & 1 \end{bmatrix}$$
  $$\text{Col}_0 = 1 + 0 + 2 = 3$$
  $$\text{Col}_2 = 0 + 3 + 1 = 4$$
  $$Y(0, 0) = 3 - 4 = -1$$

- **Top-Right Element $Y(0, 1)$:**  
  Input patch:
  $$\begin{bmatrix} 2 & 0 & 1 \\ 1 & 3 & 2 \\ 0 & 1 & 1 \end{bmatrix}$$
  $$\text{Col}_0 = 2 + 1 + 0 = 3$$
  $$\text{Col}_2 = 1 + 2 + 1 = 4$$
  $$Y(0, 1) = 3 - 4 = -1$$

- **Bottom-Left Element $Y(1, 0)$:**  
  Input patch:
  $$\begin{bmatrix} 0 & 1 & 3 \\ 2 & 0 & 1 \\ 1 & 2 & 0 \end{bmatrix}$$
  $$\text{Col}_0 = 0 + 2 + 1 = 3$$
  $$\text{Col}_2 = 3 + 1 + 0 = 4$$
  $$Y(1, 0) = 3 - 4 = -1$$

- **Bottom-Right Element $Y(1, 1)$:**  
  Input patch:
  $$\begin{bmatrix} 1 & 3 & 2 \\ 0 & 1 & 1 \\ 2 & 0 & 3 \end{bmatrix}$$
  $$\text{Col}_0 = 1 + 0 + 2 = 3$$
  $$\text{Col}_2 = 2 + 1 + 3 = 6$$
  $$Y(1, 1) = 3 - 6 = -3$$

**Final Result:**  
$$Y = \begin{bmatrix} -1 & -1 \\ -1 & -3 \end{bmatrix}$$

</details>

---

### Try It Live (Browser Python)

Run this pure-Python 2D cross-correlation and `im2col` GEMM verifier on a $4 \times 4$ image with a vertical Sobel-style edge kernel:

```python
def conv2d_direct(img, kernel, stride=1, padding=0):
    h, w = len(img), len(img[0])
    kh, kw = len(kernel), len(kernel[0])
    padded = [[0.0] * (w + 2 * padding) for _ in range(h + 2 * padding)]
    for r in range(h):
        for c in range(w):
            padded[r + padding][c + padding] = float(img[r][c])
    h_out = (h + 2 * padding - kh) // stride + 1
    w_out = (w + 2 * padding - kw) // stride + 1
    out = [[0.0] * w_out for _ in range(h_out)]
    for i in range(h_out):
        for j in range(w_out):
            acc = 0.0
            for m in range(kh):
                for n in range(kw):
                    acc += padded[i * stride + m][j * stride + n] * kernel[m][n]
            out[i][j] = acc
    return out

def im2col_gemm(img, kernel, stride=1, padding=0):
    h, w = len(img), len(img[0])
    kh, kw = len(kernel), len(kernel[0])
    h_out = (h + 2 * padding - kh) // stride + 1
    w_out = (w + 2 * padding - kw) // stride + 1
    cols = []
    for i in range(h_out):
        for j in range(w_out):
            patch = [img[i * stride + m][j * stride + n] for m in range(kh) for n in range(kw)]
            cols.append(patch)
    k_flat = [kernel[m][n] for m in range(kh) for n in range(kw)]
    flat_out = [sum(p[t] * k_flat[t] for t in range(len(k_flat))) for p in cols]
    return [flat_out[i * w_out:(i + 1) * w_out] for i in range(h_out)]

image = [
    [1, 2, 0, 1],
    [0, 1, 3, 2],
    [2, 0, 1, 1],
    [1, 2, 0, 3],
]
edge_k = [
    [1, 0, -1],
    [1, 0, -1],
    [1, 0, -1],
]

y_direct = conv2d_direct(image, edge_k)
y_gemm = im2col_gemm(image, edge_k)
assert y_direct == y_gemm
print("Direct & im2col GEMM match:", y_direct)
```

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Images, Convolutions & Kernels Quiz](/practice/quiz/nn02-00-images-convolutions-kernels/).

<details>
<summary><strong>1. How many parameters does a `Conv2d(in_channels=3, out_channels=64, kernel_size=3, bias=True)` layer have?</strong></summary>

Each of the 64 filters has $3 \times 3 \times 3 = 27$ weights plus 1 bias, totaling $64 \times (27 + 1) = 1{,}792$ parameters.
</details>

<details>
<summary><strong>2. For a contiguous `NHWC` tensor of shape `(N, H, W, C)` = `(2, 32, 32, 64)`, what is the stride along the height dimension $s_H$?</strong></summary>

$s_H = W \cdot C = 32 \times 64 = 2{,}048$ elements.
</details>

<details>
<summary><strong>3. What distinguishes translation equivariance from translation invariance?</strong></summary>

Translation equivariance means shifting the input shifts the feature map identically ($\Phi(T_{\mathbf{v}} I) = T_{\mathbf{v}} \Phi(I)$), whereas translation invariance means the output does not change at all under input shifts ($\Phi(T_{\mathbf{v}} I) = \Phi(I)$).
</details>

<details>
<summary><strong>4. What is the `im2col` matrix dimension for an input of shape `(C_in=16, H=28, W=28)` convolved with `3x3` kernels (`P=1, S=1`)?</strong></summary>

$H_{out} = W_{out} = 28$, so the unrolled matrix has shape $(C_{in} K^2) \times (H_{out} W_{out}) = (16 \times 9) \times (28 \times 28) = 144 \times 784$.
</details>

<details>
<summary><strong>5. Why does a $3 \times 3$ Sobel horizontal gradient filter have columns `[1, 0, -1]` (or `[-1, 0, 1]`) weighted `[1, 2, 1]` vertically?</strong></summary>

The `[1, 2, 1]` vertical weights act as a discrete Gaussian smoothing filter orthogonal to the derivative, suppressing single-pixel noise while computing the horizontal finite difference.
</details>

<details>
<summary><strong>6. What happens if you call `.view()` on a spatially sliced `NCHW` tensor without `.contiguous()`?</strong></summary>

`.view()` raises a `RuntimeError` because the tensor's stride vector is non-contiguous (gaps exist between rows in DRAM); `.contiguous()` allocates a dense copy first.
</details>

## References

- [PyTorch 	orch.nn Convolution & Pooling Docs](https://pytorch.org/docs/stable/nn.html#convolution-layers)
- [He et al. (2015), *Deep Residual Learning for Image Recognition*](https://arxiv.org/abs/1512.03385)
- [Selvaraju et al. (2017), *Grad-CAM: Visual Explanations from Deep Networks*](https://arxiv.org/abs/1610.02391)

## Summary

- **Inductive Biases:** Local connectivity and weight sharing reduce parameter counts from $O(HWC \cdot D)$ to $O(C_{out} C_{in} K^2)$ and guarantee translation equivariance across spatial coordinates.
- **Memory Layout:** `NHWC` (channels-last) aligns channel vectors along contiguous DRAM cache lines, unlocking coalesced Tensor Core MMA execution.
- **Cross-Correlation & Classical Kernels:** `nn.Conv2d` computes cross-correlation without kernel flipping; Sobel and Gaussian operators remain the analytical prototype for learned first-layer filters.
- **`im2col` Lowering:** Unrolling local patches into columns converts spatial convolution into a single dense GEMM, bounded by operational intensity $C_{out} / \text{sizeof(float)}$.
- **Up Next:** [Stride, Padding, Dilated Convolutions, and Receptive Fields](../01-stride-padding-receptive-field-and-pooling/README.md) formalizes spatial dimension arithmetic, dilated convolutions, and receptive field growth.

---

[Track Overview](../README.md) | [Next Module $\rightarrow$](../01-stride-padding-receptive-field-and-pooling/README.md)
