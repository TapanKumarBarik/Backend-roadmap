# Graph Convolutional Networks (GCN) and GraphSAGE

<!-- hero: hld -->
> **Estimated Time:** ~25 min reading · 30–45 min hands-on · **Compute:** CPU-compatible (GPU optional for larger runs)

> [!sixty]
> 1. **Kipf-Welling GCN is a 1st-order spectral approximation.** Truncating Chebyshev polynomials at $K=1$ collapses $\mathcal{O}(N^3)$ spectral eigendecomposition into localized $\mathcal{O}(M)$ message passing.
> 2. **Self-loops + symmetric normalization stabilize depth.** $\tilde{\mathbf{A}} = \mathbf{A} + \mathbf{I}_N$ and $\tilde{\mathbf{D}}^{-1/2}\tilde{\mathbf{A}}\tilde{\mathbf{D}}^{-1/2}$ include self-features and attenuate hub dominance.
> 3. **Full-batch GCN is transductive and memory-bound.** It requires the entire graph's $\hat{\mathbf{A}}$ at once and cannot embed brand-new unseen nodes without recomputing the graph matrix.
> 4. **GraphSAGE enables inductive mini-batching.** Sampling a fixed fanout $S_l$ per hop bounds compute to $\mathcal{O}(B \prod S_l)$ and generalizes to unseen nodes via learned aggregators.
> 5. **Concatenation acts as a learned skip connection.** Combining $[\mathbf{h}_v^{(l-1)} \parallel \mathbf{h}_{\mathcal{N}(v)}^{(l)}]$ lets GraphSAGE separate self-identity from neighbor context.
> **Prerequisites:** [Module 00: Graphs as ML Data](../00-graphs-as-ml-data-molecules-social-and-fraud-nets/README.md), [Module 01: Message Passing Neural Networks](../01-message-passing-neural-networks-mpnn/README.md), [Track 02: Convolutional Neural Networks & Vision](../../02-convolutional-neural-networks-and-vision/README.md).  
> **Estimated Time:** 30–35 min reading · 20 min hands-on | **Hardware:** CPU-only for small-graph PyTorch tests; CUDA GPU recommended for large-graph NeighborLoader benchmarks  
> **Target Audience:** Principal AI Engineers, Large-Scale Recommender Systems Architects, and Graph Systems Developers scaling deep learning across billion-scale topologies.

This module is part of [Track 05: Graph Neural Networks & Vision Transformers](../README.md).

---

## Roadmap

Spectral graph convolutions solved convolution without grid coordinates, but $\mathcal{O}(N^3)$ eigendecomposition made them unusable beyond small graphs. GCN collapsed them to linear-time spatial filters, and GraphSAGE unlocked billion-node inductive training.

After this lecture you will be able to:
- Derive the Kipf-Welling GCN layer from first-order Chebyshev polynomials and explain the renormalization trick.
- Contrast transductive full-batch GCN training against inductive mini-batch GraphSAGE training.
- Bound the neighborhood explosion problem ($\mathcal{O}(d_{\text{avg}}^L)$) using fixed-fanout neighbor sampling and bipartite Message Flow Graphs (MFGs).
- Compare Mean, LSTM, and Max-Pooling GraphSAGE aggregators and implement both GCN and GraphSAGE in PyTorch.

> [!key]
> GCN trades spectral generality for $\mathcal{O}(M)$ localized efficiency via $\tilde{\mathbf{D}}^{-1/2}\tilde{\mathbf{A}}\tilde{\mathbf{D}}^{-1/2}$, while GraphSAGE trades exact full-neighborhood aggregation for bounded-memory inductive mini-batching.

## Why this matters

> [!model]
> Think of **GCN vs. GraphSAGE** like **a full-company all-hands vs. stratified random polling**: GCN polls every single connection of every employee simultaneously (exact, but impossible at 100M users), while GraphSAGE polls a fixed sample of $S_l$ neighbors per hop so you can estimate any node's embedding—even a brand-new user—in constant batch memory.

The transition from classical Euclidean convolutions to graph convolutions historically faced a profound mathematical barrier: in Euclidean domains (such as 2D images or 1D audio), convolution is defined via spatial translation:

$$(f * g)(x) = \int f(\tau) g(x - \tau) d\tau$$

On arbitrary graphs, however, "spatial translation" is mathematically undefined. There is no natural vector space displacement $\mathbf{x} - \boldsymbol{\tau}$ across discrete, irregular node arrangements. 

The breakthrough came via **Spectral Graph Theory**: by invoking the Convolution Theorem, convolution in the spatial domain is equivalent to pointwise multiplication in the Fourier frequency domain:

$$\mathcal{F}\{f * g\} = \mathcal{F}\{f\} \cdot \mathcal{F}\{g\}$$

By projecting graph signals onto the eigenvectors of the Graph Laplacian, Bruna et al. (2013) formulated the first Spectral Graph Convolution. However, computing full eigendecompositions scaled as $\mathcal{O}(N^3)$, rendering it unusable for graphs beyond a few thousand nodes. 

In 2016, Kipf & Welling published their seminal first-order Chebyshev approximation—the **Graph Convolutional Network (GCN)**—collapsing spectral graph convolution into a localized, linear message passing operator scaling as $\mathcal{O}(M)$. 

Yet, GCN retained a catastrophic vulnerability: it was strictly **transductive** and required **full-batch** training over the entire graph adjacency matrix simultaneously. In 2017, Hamilton et al. introduced **GraphSAGE (Sample and Aggregate)**, establishing inductive, mini-batch representation learning capable of scaling to web-scale networks (Pinterest, Uber, LinkedIn) via localized neighborhood sampling.

**Step 1: Progress from spectral to local graph filters**

```mermaid
flowchart TD
    Spectral["Spectral conv (Bruna 2013): full eigendecomposition O(N^3)"]
    Spectral --> Cheb["ChebNet (Defferrard 2016): K-order Chebyshev, O(K*M)"]
    Cheb --> GCN["Kipf-Welling GCN (2016): first-order renormalized local filter, O(M)"]
```

**Step 2: Scale from full-batch GCN to sampled GraphSAGE**

```mermaid
flowchart TD
    Limit["GCN: transductive full-batch, O(N) GPU DRAM"]
    Limit --> SAGE["GraphSAGE (Hamilton 2017): inductive fixed-budget sampling"]
    SAGE --> Aggregators["Mean, pooling, or LSTM aggregators"]
    Aggregators --> Batch["Mini-batch cost O(B * S_1 * S_2)"]
```

This module unrolls the complete mathematical derivation of spectral convolutions from the Graph Fourier Transform down to Kipf-Welling's first-order approximation, contrasts transductive vs. inductive graph learning, analyzes neighborhood sampling dynamics, and constructs both models from scratch in production-grade PyTorch.

## How it works

Trace one Kipf-Welling GCN layer on a 3-node triangle graph ($N=3$, $F_{\text{in}}=4 \to F_{\text{out}}=2$):

```text
H^(0): (3, 4) ──[ Linear W: (4, 2) ]──▶ HW: (3, 2) ──[ A_hat = D~^{-1/2} A~ D~^{-1/2}: (3, 3) ]──▶ H^(1): (3, 2)
```

With self-loops added, every node in the triangle has $\tilde{d}_i = 3$, so every entry of $\hat{\mathbf{A}}$ is $\frac{1}{\sqrt{3 \cdot 3}} = \frac{1}{3}$:
1. **Linear projection:** $\mathbf{H}^{(0)}\mathbf{W}$ projects `(3, 4)` $\to$ `(3, 2)`.
2. **Symmetric propagation:** Multiplying by $\hat{\mathbf{A}}$ averages each node with its 2 neighbors and itself: $\mathbf{h}_0^{(1)} = \operatorname{ReLU}(\frac{1}{3}(\mathbf{z}_0 + \mathbf{z}_1 + \mathbf{z}_2))$.
3. **GraphSAGE contrast:** Instead of multiplying the full `(N, N)` matrix, GraphSAGE samples $S_l$ neighbors (e.g., $B=512$, fanout $[25, 10]$ $\implies$ at most $128{,}000$ support nodes) and concatenates $[\mathbf{h}_v \parallel \mathbf{h}_{\mathcal{N}(v)}]$ (`(B, 2D) -> (B, D)`).

**Predict before you slide:** In the lab below, predict how node features converge as you stack more GCN layers without residual connections.

<!-- play: nn-gnn-vit-lab -->

---

## 1. Spectral Graph Convolutions & Theoretical Foundations

### 1.1 The Graph Fourier Transform

Let $\mathcal{G} = (\mathcal{V}, \mathcal{E})$ be an undirected graph with $N$ vertices, and let $\mathbf{L} = \mathbf{D} - \mathbf{A} \in \mathbb{R}^{N \times N}$ be its unnormalized Graph Laplacian (or $\mathbf{L}_{\text{sym}} = \mathbf{I} - \mathbf{D}^{-1/2} \mathbf{A} \mathbf{D}^{-1/2}$). 

Because $\mathbf{L}$ is a real symmetric matrix, the Spectral Theorem guarantees that it admits an orthogonal eigendecomposition:

$$\mathbf{L} = \mathbf{U} \mathbf{\Lambda} \mathbf{U}^T = \sum_{k=1}^N \lambda_k \mathbf{u}_k \mathbf{u}_k^T$$

where:
- $\mathbf{U} = [\mathbf{u}_1, \mathbf{u}_2, \dots, \mathbf{u}_N] \in \mathbb{R}^{N \times N}$ is the orthonormal matrix of eigenvectors ($\mathbf{U} \mathbf{U}^T = \mathbf{U}^T \mathbf{U} = \mathbf{I}$).
- $\mathbf{\Lambda} = \text{diag}(\lambda_1, \lambda_2, \dots, \lambda_N)$ is the diagonal matrix of non-negative eigenvalues (graph frequencies) sorted as $0 = \lambda_1 \le \lambda_2 \le \dots \le \lambda_N$.

In classical continuous harmonic analysis, the Fourier transform decomposes a signal $f(t)$ into a linear combination of complex exponentials $e^{i \omega t}$, which are the eigenfunctions of the continuous Laplace-Beltrami operator $\nabla^2 e^{i \omega t} = -\omega^2 e^{i \omega t}$. 

By direct analogy, the eigenvectors $\mathbf{u}_k$ of the Graph Laplacian form the **Graph Fourier Basis**, and the eigenvalues $\lambda_k$ represent the corresponding **frequencies**:
- Small eigenvalues $\lambda \approx 0$ correspond to smooth, slowly varying signals across edges (low frequencies).
- Large eigenvalues $\lambda \approx \lambda_{\max}$ correspond to rapidly oscillating signals between adjacent nodes (high frequencies).

```
Low Frequency (lambda_1 = 0): Smooth, constant signal across graph
  (+) ---- (+) ---- (+) ---- (+) ---- (+)
  
High Frequency (lambda_N): Alternating signs across neighboring nodes
  (+) ---- (-) ---- (+) ---- (-) ---- (+)
```

#### Graph Fourier Transform of Signal $\mathbf{x} \in \mathbb{R}^N$:
$$\hat{\mathbf{x}} = \mathcal{GFT}\{\mathbf{x}\} = \mathbf{U}^T \mathbf{x}$$

Component-wise: $\hat{x}_k = \mathbf{u}_k^T \mathbf{x} = \sum_{i=1}^N u_{ki} x_i$.

#### Inverse Graph Fourier Transform:
$$\mathbf{x} = \mathcal{IGFT}\{\hat{\mathbf{x}}\} = \mathbf{U} \hat{\mathbf{x}} = \sum_{k=1}^N \hat{x}_k \mathbf{u}_k$$

### 1.2 The Spectral Convolution Operator

By the Convolution Theorem, the spectral convolution of a graph signal $\mathbf{x} \in \mathbb{R}^N$ with a parameterized filter $\mathbf{y} \in \mathbb{R}^N$ is defined as the inverse Fourier transform of their element-wise frequency product:

$$\mathbf{x} \star_{\mathcal{G}} \mathbf{y} = \mathcal{IGFT}\left( \mathcal{GFT}\{\mathbf{x}\} \odot \mathcal{GFT}\{\mathbf{y}\} \right) = \mathbf{U} \left( (\mathbf{U}^T \mathbf{x}) \odot (\mathbf{U}^T \mathbf{y}) \right)$$

Let $g_{\boldsymbol{\theta}}(\mathbf{\Lambda}) = \text{diag}(\mathbf{U}^T \mathbf{y}) = \text{diag}(\theta_1, \theta_2, \dots, \theta_N)$ denote a diagonal matrix of learnable filter parameters acting directly on the graph frequencies. Then:

$$\mathbf{x} \star_{\mathcal{G}} g_{\boldsymbol{\theta}} = \mathbf{U} g_{\boldsymbol{\theta}}(\mathbf{\Lambda}) \mathbf{U}^T \mathbf{x}$$

#### Critical Computational Bottlenecks of Naive Spectral Convolutions:
1. **Computational Complexity $\mathcal{O}(N^3)$:** Diagonalizing $\mathbf{L}$ to obtain $\mathbf{U}$ requires an $\mathcal{O}(N^3)$ eigendecomposition.
2. **Memory Footprint $\mathcal{O}(N^2)$:** The eigenvector matrix $\mathbf{U}$ is dense; multiplying $\mathbf{U} \mathbf{x}$ requires $\mathcal{O}(N^2)$ memory and operations.
3. **Lack of Spatial Locality:** Arbitrary frequency filters $g_{\boldsymbol{\theta}}(\mathbf{\Lambda})$ have global spatial support: modifying the feature of a single node immediately affects all other nodes across the entire network.
4. **Non-Inductive:** The eigenvectors $\mathbf{U}$ are uniquely bound to the specific graph topology $\mathcal{G}$. A filter learned on $\mathbf{U}_{\text{graph1}}$ cannot be transferred to a new graph $\mathcal{G}_2$ with eigenvectors $\mathbf{U}_{\text{graph2}}$.

---

## 2. Chebyshev Polynomials & The Kipf-Welling Approximation

### 2.1 Truncated Chebyshev Polynomials (ChebNet)

To resolve the spatial localization and $\mathcal{O}(N^3)$ complexity bottlenecks, Hammond et al. (2011) and Defferrard et al. (2016, *ChebNet*) proposed approximating the spectral filter $g_{\boldsymbol{\theta}}(\mathbf{\Lambda})$ using a truncated expansion of **Chebyshev polynomials** up to order $K$:

$$g_{\boldsymbol{\theta}}(\mathbf{\Lambda}) \approx \sum_{k=0}^K \theta_k T_k(\tilde{\mathbf{\Lambda}})$$

where:
- $\tilde{\mathbf{\Lambda}} = \frac{2}{\lambda_{\max}} \mathbf{\Lambda} - \mathbf{I}_N$ is the shifted diagonal matrix of eigenvalues scaled into the domain $[-1, 1]$.
- $\boldsymbol{\theta} \in \mathbb{R}^{K+1}$ is a vector of Chebyshev coefficients.
- $T_k(x)$ is the Chebyshev polynomial of order $k$, defined by the recurrence relation:
  $$T_0(x) = 1, \quad T_1(x) = x, \quad T_k(x) = 2x T_{k-1}(x) - T_{k-2}(x)$$

Substituting this polynomial back into the spectral convolution formula:

$$\mathbf{x} \star_{\mathcal{G}} g_{\boldsymbol{\theta}} = \mathbf{U} \left( \sum_{k=0}^K \theta_k T_k(\tilde{\mathbf{\Lambda}}) \right) \mathbf{U}^T \mathbf{x} = \sum_{k=0}^K \theta_k \mathbf{U} T_k(\tilde{\mathbf{\Lambda}}) \mathbf{U}^T \mathbf{x}$$

Because $\mathbf{U} \mathbf{\Lambda}^k \mathbf{U}^T = (\mathbf{U} \mathbf{\Lambda} \mathbf{U}^T)^k = \mathbf{L}^k$, the polynomial applies directly to the scaled matrix Laplacian:

$$\mathbf{x} \star_{\mathcal{G}} g_{\boldsymbol{\theta}} = \sum_{k=0}^K \theta_k T_k(\tilde{\mathbf{L}}) \mathbf{x}$$

where $\tilde{\mathbf{L}} = \frac{2}{\lambda_{\max}} \mathbf{L}_{\text{sym}} - \mathbf{I}_N$.

#### Mathematical Triumph of ChebNet:
- **Zero Eigendecomposition:** The filter no longer requires computing eigenvectors $\mathbf{U}$.
- **Strict $K$-Hop Spatial Locality:** Because $\tilde{\mathbf{L}}^k$ only possesses non-zero entries between nodes separated by a shortest-path distance of at most $k$ hops, a $K$-th order Chebyshev filter is **strictly $K$-hop localized**.
- **Linear Complexity:** Evaluating $\tilde{\mathbf{L}} \mathbf{x}$ using sparse-dense matrix multiplication takes $\mathcal{O}(M)$ time. Computing the $K$-th order expansion takes $\mathcal{O}(K \cdot M)$ operations.

### 2.2 Kipf-Welling First-Order GCN Derivation

Kipf & Welling (ICLR 2017) observed that neural networks can stack multiple localized layers instead of using a large polynomial order $K$ in a single layer. They introduced three successive mathematical simplifications:

#### Step 1: First-Order Truncation ($K = 1$)
Truncate the Chebyshev expansion to $K = 1$:

$$\mathbf{x} \star_{\mathcal{G}} g_{\boldsymbol{\theta}} \approx \theta_0 T_0(\tilde{\mathbf{L}}) \mathbf{x} + \theta_1 T_1(\tilde{\mathbf{L}}) \mathbf{x} = \theta_0 \mathbf{x} + \theta_1 \tilde{\mathbf{L}} \mathbf{x}$$

#### Step 2: Spectral Radius Upper-Bound Assumption
Assume $\lambda_{\max} \approx 2$ (which is strictly true or closely bounded for normalized graph Laplacians). Then:

$$\tilde{\mathbf{L}} = \frac{2}{\lambda_{\max}} \mathbf{L}_{\text{sym}} - \mathbf{I}_N \approx \mathbf{L}_{\text{sym}} - \mathbf{I}_N = (\mathbf{I}_N - \mathbf{D}^{-1/2} \mathbf{A} \mathbf{D}^{-1/2}) - \mathbf{I}_N = -\mathbf{D}^{-1/2} \mathbf{A} \mathbf{D}^{-1/2}$$

Substituting this into the convolution equation:

$$\mathbf{x} \star_{\mathcal{G}} g_{\boldsymbol{\theta}} \approx \theta_0 \mathbf{x} - \theta_1 \mathbf{D}^{-1/2} \mathbf{A} \mathbf{D}^{-1/2} \mathbf{x}$$

#### Step 3: Parameter Tying ($\theta = \theta_0 = -\theta_1$)
To constrain parameter count and prevent overfitting on small graphs, set $\theta = \theta_0 = -\theta_1$:

$$\mathbf{x} \star_{\mathcal{G}} g_{\boldsymbol{\theta}} \approx \theta \left( \mathbf{I}_N + \mathbf{D}^{-1/2} \mathbf{A} \mathbf{D}^{-1/2} \right) \mathbf{x}$$

#### Step 4: The Renormalization Trick
The operator $\mathbf{I}_N + \mathbf{D}^{-1/2} \mathbf{A} \mathbf{D}^{-1/2}$ has eigenvalues in the range $[0, 2]$. Repeated multiplication of this operator across $L$ deep layers causes numerical instability: the scale of the activations grows exponentially as $2^L$, triggering exploding gradients.

To remedy this, Kipf & Welling introduced the **Renormalization Trick**:
Add self-loops directly to the adjacency matrix *before* degree normalization:

$$\tilde{\mathbf{A}} = \mathbf{A} + \mathbf{I}_N, \quad \tilde{\mathbf{D}}_{ii} = \sum_{j} \tilde{A}_{ij} = d_i + 1$$

The renormalized propagation matrix is defined as:

$$\hat{\mathbf{A}} = \tilde{\mathbf{D}}^{-1/2} \tilde{\mathbf{A}} \tilde{\mathbf{D}}^{-1/2}$$

Generalized to multi-channel feature matrices $\mathbf{H}^{(l)} \in \mathbb{R}^{N \times D_l}$ with learnable parameter matrix $\mathbf{W}^{(l)} \in \mathbb{R}^{D_l \times D_{l+1}}$ and activation function $\sigma(\cdot)$:

$$\mathbf{H}^{(l+1)} = \sigma\left( \tilde{\mathbf{D}}^{-1/2} \tilde{\mathbf{A}} \tilde{\mathbf{D}}^{-1/2} \mathbf{H}^{(l)} \mathbf{W}^{(l)} \right)$$

Component-wise, for node $v_i$:

$$\mathbf{h}_i^{(l+1)} = \sigma\left( \sum_{j \in \mathcal{N}(i) \cup \{i\}} \frac{1}{\sqrt{\tilde{d}_i \tilde{d}_j}} \mathbf{h}_j^{(l)} \mathbf{W}^{(l)} \right)$$

---

## 3. GraphSAGE: Inductive Neighborhood Sampling

While Kipf-Welling GCN achieved state-of-the-art accuracy on transductive citation benchmarks (Cora, Citeseer, Pubmed), its mathematical structure imposes two fatal real-world limitations:
1. **Full-Batch Requirement:** Evaluating $\tilde{\mathbf{D}}^{-1/2} \tilde{\mathbf{A}} \tilde{\mathbf{D}}^{-1/2} \mathbf{H} \mathbf{W}$ requires loading the entire adjacency matrix $\mathbf{A}$ and all node features $\mathbf{H}$ into GPU VRAM simultaneously. On graphs with $10^8$ nodes and $10^9$ edges, this causes immediate CUDA OOM.
2. **Transductive Inability:** GCN cannot generate representations for newly added nodes without recomputing the entire normalized Laplacian and re-training.

Hamilton, Ying, and Leskovec (NeurIPS 2017) solved this with **GraphSAGE (Sample and Aggregate)**.

**Step 1: Sample and aggregate a two-hop neighborhood**

```mermaid
flowchart TD
    Samples["Target v in batch B<br/>Uniform S_1 sample N_1(v)<br/>Uniform S_2 sample N_2(u) for u in N_1(v)"]
    Samples --> Aggregation["Layer 1 aggregates N_2(u) into N_1(v)<br/>Layer 2 aggregates N_1(v) into target v"]
```

**Step 2: Choose a GraphSAGE aggregator**

```mermaid
flowchart TD
    Options["Mean: concatenate h_v and mean(h_u)<br/>Pooling: element-wise max_u ReLU(W_pool * h_u + b)<br/>LSTM: symmetric random permutation through LSTM cell"]
```

### 3.1 Inductive Neighborhood Sampling

Instead of aggregating over the full neighborhood $\mathcal{N}(v)$ (which may contain millions of nodes for hubs), GraphSAGE samples a **fixed-size uniform random subset** of neighbors at each layer $k$:

$$\mathcal{N}_k(v) \sim \text{UniformRandomChoice}\left(\mathcal{N}(v), S_k\right)$$

where $S_k$ is the sampling budget for layer $k$ (typically $S_1 = 25, S_2 = 10$).

#### Mathematical Receptive Field Bounds:
For a mini-batch of seed nodes $\mathcal{B} \subset \mathcal{V}$ of size $B = |\mathcal{B}|$, a $K$-layer GraphSAGE network has a bounded worst-case memory footprint:

$$\text{Nodes Loaded} \le B \times \prod_{k=1}^K S_k$$

For $B = 512, S_1 = 15, S_2 = 10$, the total number of nodes loaded into GPU memory per batch is strictly bounded by $512 \times 15 \times 10 = 76,800$ nodes—completely decoupling GPU memory consumption from the total graph size $N$.

### 3.2 GraphSAGE Aggregator Architectures

GraphSAGE decouples the neighbor aggregation from the node's own representation via explicit **concatenation**:

$$\mathbf{h}_{\mathcal{N}(v)}^{(k)} = \text{AGGREGATE}_k\left( \left\{ \mathbf{h}_u^{(k-1)} \;\middle|\; u \in \mathcal{N}_k(v) \right\} \right)$$

$$\mathbf{h}_v^{(k)} = \sigma\left( \mathbf{W}^{(k)} \cdot \left[ \mathbf{h}_v^{(k-1)} \,\|\, \mathbf{h}_{\mathcal{N}(v)}^{(k)} \right] \right)$$

$$\mathbf{h}_v^{(k)} \leftarrow \frac{\mathbf{h}_v^{(k)}}{\|\mathbf{h}_v^{(k)}\|_2}$$

#### 1. Mean Aggregator
Approximates Kipf-Welling GCN by computing the arithmetic mean:

$$\mathbf{h}_v^{(k)} = \sigma\left( \mathbf{W} \cdot \text{mean}\left( \{\mathbf{h}_v^{(k-1)}\} \cup \{\mathbf{h}_u^{(k-1)} : u \in \mathcal{N}_k(v)\} \right) \right)$$

#### 2. Pooling Aggregator (Max-Pooling over MLP)
Feeds each neighbor through a fully connected layer and applies element-wise maximum:

$$\mathbf{h}_{\mathcal{N}(v)}^{(k)} = \max\left( \left\{ \sigma\left( \mathbf{W}_{\text{pool}} \mathbf{h}_u^{(k-1)} + \mathbf{b} \right) \;\middle|\; u \in \mathcal{N}_k(v) \right\} \right)$$

This isolates salient features across the neighborhood independent of neighborhood size.

#### 3. LSTM Aggregator
Possesses high expressive capacity, but LSTMs are inherently sequence-dependent (non-permutation invariant). GraphSAGE circumvents this by applying the LSTM to a **randomly permuted sequence** of the sampled neighborhood.

---

## 4. Constructed Engineering Scenario

### The \$1.84M E-Commerce Graph Recommendation Outage

> [!NOTE]
> **Constructed Engineering Scenario:** This is a hypothetical failure scenario constructed to illustrate a real engineering failure mechanism. Any system names, timelines, and cost or impact figures are illustrative estimates (based on assumed cluster rates, traffic, or transaction volumes) rather than a documented historical incident.

```
================================================================================
CONSTRUCTED ENGINEERING SCENARIO: #ECOMM-REC-4412
SEVERITY: P1 (Catastrophic Black Friday Revenue Loss)
SYSTEM: Real-Time Personalized Collaborative Filtering Graph (ShopGraph-V2)
DATE: November 29, 2024 (Black Friday Peak)
FINANCIAL LOSS: $1,840,000 in dropped transactions and redundant compute provisioning
================================================================================
```

#### Incident Timeline
- **T-00:00 (Nov 29, 00:01 EST):** Black Friday shopping begins. Ingestion gateway throughput jumps from 4,000 to 88,000 queries per second (QPS).
- **T+00:15 (Nov 29, 00:16 EST):** The real-time GCN inference engine (`v2.1.0`) running across 48 AWS `g5.12xlarge` instances begins reporting response latency spikes from $18\text{ ms}$ to $4,200\text{ ms}$.
- **T+00:22 (Nov 29, 00:23 EST):** P99 latency breaches 10 seconds. Microservice circuit breakers trip; product recommendation carousels render blank spaces across mobile and desktop apps.
- **T+00:35 (Nov 29, 00:36 EST):** Worker pods crash systematically with `CUDA out of memory: tried to allocate 28.4 GiB`. Autoscaling groups provision 120 emergency GPU nodes; new nodes crash immediately upon connecting to the graph store.
- **T+02:45 (Nov 29, 02:46 EST):** SRE and ML platform teams roll back to a fallback cached matrix-factorization service. Normal traffic resumes, but over \$1.84M in cart checkout conversions are lost.

**Step 1: Expand the cached recommendation neighborhood**

```mermaid
sequenceDiagram
    participant App as Client
    participant API as Recs API and Redis cache
    participant Worker as GCN worker

    App->>API: Get recommendations for U_8492
    API->>Worker: Load cached subgraph for U_8492
    Note over API: Redis subgraph includes a Deal of the Day item
    Worker->>Worker: Expand full two-hop receptive field
    Note over Worker: Item degree d = 4,200,000. Layer 1 has 4.2M neighbors and layer 2 reaches 120M nodes
```

**Step 2: Trace the allocation failure to the client**

```mermaid
sequenceDiagram
    participant Worker as GCN worker
    participant API as Recs API and Redis cache
    participant App as Client

    Worker->>Worker: Allocate 120M x 128 x 4 bytes = 61.4 GB
    Worker-->>API: CUDA OOM and process killed with exit 137
    API-->>App: HTTP 504 and empty carousel
```

#### Root Cause Analysis
1. **Unbounded Neighborhood Expansion ("Neighbor Explosion"):** The recommendation engine was deployed using an unconstrained 2-hop GCN. In production, users co-interact with viral flash-sale items ("Deal of the Day"). These items are **massive topological hubs** with $d_v > 4,000,000$.
2. **Exponential Matrix Expansion:** In an unconstrained $L$-hop GCN, the receptive field size scales as:
   $$|\mathcal{V}_{\text{receptive}}| = \mathcal{O}(d^L)$$
   When an ego-net traversed a viral hub, the 2-hop neighborhood expanded to over 120 million candidate nodes, requiring over 60 GB of activation memory for a single inference call.
3. **Absence of Inductive Neighborhood Budgeting:** The team had evaluated GCN on offline academic benchmarks where node degrees rarely exceed 100, completely missing the power-law degree distributions of live consumer graphs.

#### Architecture Remediation
- Replaced the unconstrained full-neighborhood GCN with **GraphSAGE Inductive Neighborhood Sampling**, enforcing strict bounds: $S_1 = 15$ for hop 1 and $S_2 = 10$ for hop 2.
- Maximum nodes evaluated per user query dropped from $120,000,000$ to exactly $1 + 15 + (15 \times 10) = 166$ nodes.
- P99 inference latency stabilized at **$6.2\text{ ms}$**, and memory per inference request dropped from 61.4 GB to less than **$1.8\text{ MB}$**, eliminating OOM crashes permanently.

---

## Build it step by step

Below is a complete, production-grade PyTorch implementation of:
1. **Kipf-Welling GCN Layer** utilizing sparse matrix multiplication (`torch.sparse.mm`).
2. **GraphSAGE Inductive Layer** supporting `mean` and `pool` aggregations.
3. **Inductive Neighborhood Sampler** for mini-batch generation.

```python
"""
Production-Grade GCN and GraphSAGE Implementation from Scratch in PyTorch.
Features Sparse Kipf-Welling GCN, Inductive GraphSAGE, and Neighborhood Sampler.
"""

import math
from typing import List, Tuple, Optional
import torch
import torch.nn as nn
import torch.nn.functional as F


# ============================================================================
# 1. Kipf-Welling Graph Convolutional Network (GCN)
# ============================================================================

class SparseGCNLayer(nn.Module):
    """
    Kipf-Welling Spectral Graph Convolutional Layer:
    H^(l+1) = \sigma( \tilde{D}^{-1/2} \tilde{A} \tilde{D}^{-1/2} H^(l) W^(l) )
    Implemented via Sparse-Dense Matrix Multiplications (SpMM).
    """
    def __init__(self, in_features: int, out_features: int, bias: bool = True) -> None:
        super().__init__()
        self.in_features = in_features
        self.out_features = out_features
        self.weight = nn.Parameter(torch.empty(in_features, out_features))
        if bias:
            self.bias = nn.Parameter(torch.empty(out_features))
        else:
            self.register_parameter('bias', None)
        self.reset_parameters()

    def reset_parameters(self) -> None:
        # Glorot (Xavier) uniform initialization
        nn.init.xavier_uniform_(self.weight)
        if self.bias is not None:
            nn.init.zeros_(self.bias)

    @staticmethod
    def build_normalized_adjacency(edge_index: torch.Tensor, num_nodes: int) -> torch.Tensor:
        """
        Computes sparse normalized adjacency matrix: \hat{A} = \tilde{D}^{-1/2} \tilde{A} \tilde{D}^{-1/2}
        with added self-loops \tilde{A} = A + I_N.
        """
        device = edge_index.device
        # 1. Add self-loops to edge_index
        loop_index = torch.arange(0, num_nodes, dtype=torch.long, device=device)
        loop_index = loop_index.unsqueeze(0).repeat(2, 1)
        full_edge_index = torch.cat([edge_index, loop_index], dim=1)
        
        # 2. Compute degrees \tilde{d}_i
        src, dst = full_edge_index[0], full_edge_index[1]
        ones = torch.ones(full_edge_index.shape[1], dtype=torch.float32, device=device)
        deg = torch.zeros(num_nodes, dtype=torch.float32, device=device)
        deg.index_add_(0, dst, ones)
        
        # 3. Compute degree normalizations: d^{-1/2}
        deg_inv_sqrt = torch.pow(torch.clamp(deg, min=1e-12), -0.5)
        
        # 4. Compute edge weights: \tilde{d}_i^{-1/2} * 1.0 * \tilde{d}_j^{-1/2}
        norm_weights = deg_inv_sqrt[src] * deg_inv_sqrt[dst]
        
        # 5. Construct Sparse COO Tensor
        adj_normalized = torch.sparse_coo_tensor(
            indices=full_edge_index,
            values=norm_weights,
            size=(num_nodes, num_nodes),
            device=device
        ).coalesce()
        
        return adj_normalized

    def forward(self, h: torch.Tensor, norm_adj: torch.Tensor) -> torch.Tensor:
        """
        Args:
            h: Node feature matrix (N, in_features).
            norm_adj: Precomputed Sparse Tensor \hat{A} of shape (N, N).
        Returns:
            Transformed features (N, out_features).
        """
        # Linear feature projection: (N, in_features) @ (in_features, out_features)
        support = torch.mm(h, self.weight)
        # Sparse Matrix Multiplication (SpMM): \hat{A} @ support
        output = torch.sparse.mm(norm_adj, support)
        if self.bias is not None:
            output = output + self.bias
        return output


# ============================================================================
# 2. GraphSAGE Inductive Layer & Sampler
# ============================================================================

class NeighborSampler:
    """
    Fixed-budget inductive uniform neighborhood sampler.
    Generates multi-hop computation graphs for mini-batch training.
    """
    def __init__(self, edge_index: torch.Tensor, num_nodes: int) -> None:
        self.num_nodes = num_nodes
        # Build adjacency list
        self.adj_list: List[List[int]] = [[] for _ in range(num_nodes)]
        src, dst = edge_index[0].tolist(), edge_index[1].tolist()
        for u, v in zip(src, dst):
            self.adj_list[u].append(v)

    def sample_layer(self, nodes: List[int], sample_size: int) -> Tuple[List[int], torch.Tensor, torch.Tensor]:
        """
        Samples sample_size neighbors for each node in nodes.
        Returns:
            unique_nodes: All unique nodes involved (parents + children).
            sub_edge_index: Local re-indexed edge tensor.
            parent_mask: Mask of target root nodes.
        """
        all_nodes_dict = {node: i for i, node in enumerate(nodes)}
        edges = []
        
        for parent in nodes:
            neighbors = self.adj_list[parent]
            if len(neighbors) == 0:
                # Self-loop fallback for isolated nodes
                sampled = [parent] * sample_size
            elif len(neighbors) < sample_size:
                # Sample with replacement if neighborhood is smaller than budget
                indices = torch.randint(0, len(neighbors), (sample_size,)).tolist()
                sampled = [neighbors[i] for i in indices]
            else:
                # Uniform random sample without replacement
                perm = torch.randperm(len(neighbors))[:sample_size].tolist()
                sampled = [neighbors[i] for i in perm]
                
            for child in sampled:
                if child not in all_nodes_dict:
                    all_nodes_dict[child] = len(all_nodes_dict)
                edges.append((all_nodes_dict[child], all_nodes_dict[parent]))
                
        sub_edge_index = torch.tensor(edges, dtype=torch.long).T
        unique_nodes = list(all_nodes_dict.keys())
        return unique_nodes, sub_edge_index


class GraphSAGELayer(nn.Module):
    """
    GraphSAGE Layer:
    h_N(v) = AGGREGATE({h_u, u \in N(v)})
    h_v = \sigma( W * [h_v || h_N(v)] )
    h_v = h_v / ||h_v||_2
    """
    def __init__(
        self,
        in_features: int,
        out_features: int,
        aggregator_type: str = "mean",
        normalize: bool = True
    ) -> None:
        super().__init__()
        self.in_features = in_features
        self.out_features = out_features
        self.aggregator_type = aggregator_type.lower()
        self.normalize = normalize
        
        if self.aggregator_type == "mean":
            # Concat self + neighbor mean -> 2 * in_features
            self.weight = nn.Linear(in_features * 2, out_features, bias=True)
        elif self.aggregator_type == "pool":
            self.pool_mlp = nn.Sequential(
                nn.Linear(in_features, in_features),
                nn.ReLU()
            )
            self.weight = nn.Linear(in_features * 2, out_features, bias=True)
        else:
            raise ValueError(f"Unsupported aggregator: {self.aggregator_type}")
            
        self.reset_parameters()

    def reset_parameters(self) -> None:
        nn.init.xavier_uniform_(self.weight.weight)
        nn.init.zeros_(self.weight.bias)

    def forward(self, h_all: torch.Tensor, edge_index: torch.Tensor, num_targets: int) -> torch.Tensor:
        """
        Args:
            h_all: Features of all nodes involved in computation (N_all, in_features).
                   Indices 0 to num_targets-1 correspond to the target nodes!
            edge_index: (2, M) local edge tensor where [0] is child, [1] is target.
            num_targets: Number of target nodes being updated.
        Returns:
            Updated embeddings for target nodes (num_targets, out_features).
        """
        src_idx, dst_idx = edge_index[0], edge_index[1]
        
        if self.aggregator_type == "mean":
            # Gather neighbor representations
            neighbor_feats = h_all[src_idx]
            # Accumulate mean into target nodes
            h_neigh = torch.zeros((num_targets, self.in_features), device=h_all.device)
            h_neigh.index_add_(0, dst_idx, neighbor_feats)
            
            degrees = torch.zeros((num_targets, 1), device=h_all.device)
            ones = torch.ones((neighbor_feats.shape[0], 1), device=h_all.device)
            degrees.index_add_(0, dst_idx, ones)
            h_neigh = h_neigh / torch.clamp(degrees, min=1.0)
            
        elif self.aggregator_type == "pool":
            transformed = self.pool_mlp(h_all[src_idx])
            h_neigh = torch.zeros((num_targets, self.in_features), device=h_all.device)
            h_neigh.fill_(float('-inf'))
            h_neigh.scatter_reduce_(0, dst_idx.unsqueeze(-1).expand(-1, self.in_features), 
                                   transformed, reduce="amax", include_self=False)
            h_neigh = torch.where(torch.isneginf(h_neigh), torch.zeros_like(h_neigh), h_neigh)

        # Concatenate target's own features with aggregated neighbor features
        h_self = h_all[:num_targets]
        h_concat = torch.cat([h_self, h_neigh], dim=-1)
        
        # Linear transform + non-linearity
        out = F.relu(self.weight(h_concat))
        
        # L2 Normalization
        if self.normalize:
            out = F.normalize(out, p=2, dim=-1)
            
        return out


# ============================================================================
# Verification & Numerical Test Harness
# ============================================================================

def run_gcn_sage_verification() -> None:
    print("[*] Commencing GCN & GraphSAGE Numerical Verification...")
    torch.manual_seed(42)
    
    num_nodes = 10
    feat_dim = 16
    hidden_dim = 32
    
    # Generate random connected edge index
    edge_list = [
        (0, 1), (1, 2), (2, 3), (3, 4), (4, 5),
        (5, 6), (6, 7), (7, 8), (8, 9), (9, 0),
        (1, 3), (2, 5), (4, 8), (0, 6)
    ]
    # Symmetrize edges
    rev_edges = [(v, u) for (u, v) in edge_list]
    all_edges = list(set(edge_list + rev_edges))
    edge_index = torch.tensor(all_edges, dtype=torch.long).T
    
    x = torch.randn(num_nodes, feat_dim)
    
    # ------------------------------------------------------------------------
    # 1. Test Sparse Kipf-Welling GCN
    # ------------------------------------------------------------------------
    norm_adj = SparseGCNLayer.build_normalized_adjacency(edge_index, num_nodes)
    assert norm_adj.is_sparse, "Adjacency matrix must be stored as sparse tensor!"
    
    gcn_layer = SparseGCNLayer(in_features=feat_dim, out_features=hidden_dim)
    gcn_out = gcn_layer(x, norm_adj)
    assert gcn_out.shape == (num_nodes, hidden_dim), f"GCN output shape mismatch: {gcn_out.shape}"
    assert not torch.isnan(gcn_out).any(), "NaN found in GCN output!"
    print(f"[+] PASS: Kipf-Welling Sparse GCN layer forward pass verified. Shape: {gcn_out.shape}")
    
    # ------------------------------------------------------------------------
    # 2. Test GraphSAGE Neighbor Sampling & Inductive Forward Pass
    # ------------------------------------------------------------------------
    sampler = NeighborSampler(edge_index, num_nodes)
    target_nodes = [0, 3, 7] # Mini-batch of 3 target nodes
    sample_budget = 4
    
    unique_nodes, sub_edges = sampler.sample_layer(target_nodes, sample_size=sample_budget)
    assert len(unique_nodes) >= len(target_nodes), "Sampled nodes must include root nodes"
    
    sage_layer = GraphSAGELayer(in_features=feat_dim, out_features=hidden_dim, aggregator_type="mean")
    h_sub = x[unique_nodes]
    sage_out = sage_layer(h_sub, sub_edges, num_targets=len(target_nodes))
    
    assert sage_out.shape == (len(target_nodes), hidden_dim), \
        f"GraphSAGE output shape mismatch: {sage_out.shape}"
    # Verify L2 normalization
    norms = torch.norm(sage_out, p=2, dim=-1)
    assert torch.allclose(norms, torch.ones_like(norms), atol=1e-5), \
        f"GraphSAGE output not properly L2 normalized: {norms}"
    print(f"[+] PASS: GraphSAGE mini-batch sampling and forward pass verified. Norms: {norms.tolist()}")
    
    # ------------------------------------------------------------------------
    # 3. Test GraphSAGE Pool Aggregator
    # ------------------------------------------------------------------------
    sage_pool_layer = GraphSAGELayer(in_features=feat_dim, out_features=hidden_dim, aggregator_type="pool")
    sage_pool_out = sage_pool_layer(h_sub, sub_edges, num_targets=len(target_nodes))
    assert sage_pool_out.shape == (len(target_nodes), hidden_dim)
    print("[+] PASS: GraphSAGE Max-Pooling aggregator verified.")
    
    print("[*] All GCN and GraphSAGE tests executed successfully!")


if __name__ == "__main__":
    run_gcn_sage_verification()
```

---

## Common mistakes and debugging

> [!pitfall]
> **Running multi-layer mini-batch GNNs without neighbor fanout caps triggers neighborhood explosion.** With average degree $d = 50$ and $L = 4$ layers, a single seed node expands to $50^4 = 6.25\text{ million}$ receptive-field nodes, pulling the entire graph into GPU memory and causing immediate OOM.

### 6.1 The Transductive Evaluation Leak
- **Antipattern:** Including validation or test nodes in the adjacency matrix during degree normalization calculation ($\tilde{\mathbf{D}}^{-1/2} \tilde{\mathbf{A}} \tilde{\mathbf{D}}^{-1/2}$) in an inductive task.
- **Root Cause:** Even if test node *labels* and *features* are masked, their topological links propagate information into training node representations during message passing, leaking test structure into model weights.
- **Production Fix:** Strictly partition the graph: remove all test nodes and test edges from the graph prior to training when evaluating inductive generalization.

### 6.2 Sampling Without Replacement Deadlocks
- **Antipattern:** Enforcing strict sampling *without replacement* in GraphSAGE when a node's actual degree $d_v$ is smaller than the sampling budget $S_k$ ($d_v < S_k$).
- **Root Cause:** The sampler raises an index exception or crashes when attempting to select 25 unique items from a list of 2 neighbors.
- **Production Fix:** Fall back to sampling *with replacement* or repeat self-loops when $d_v < S_k$.

### 6.3 Vanishing Self-Representation in GCN
- **Antipattern:** Omitting the self-loop renormalization trick ($\tilde{\mathbf{A}} = \mathbf{A} + \mathbf{I}_N$) in GCN.
- **Root Cause:** If $\mathbf{A}_{ii} = 0$, a node's new state $\mathbf{h}_v^{(l+1)}$ is computed solely as a weighted sum of its neighbors' states. The node's own feature $\mathbf{h}_v^{(l)}$ is completely erased at every step, causing severe feature degradation.
- **Production Fix:** Always add identity self-loops before degree normalization, or explicitly adopt GraphSAGE's concatenation pattern $[\mathbf{h}_v \,\|\, \mathbf{h}_{\mathcal{N}(v)}]$.

---

## Check your understanding

### Practical Exercises & Self-Assessment Drills

### Drill 1: Manual Calculation of Kipf-Welling Renormalized Adjacency
Consider an unweighted undirected triangle graph ($K_3$) with 3 nodes:
Edges: $(0, 1), (1, 2), (2, 0)$.
1. Write the original adjacency matrix $\mathbf{A}$ and add self-loops to obtain $\tilde{\mathbf{A}} = \mathbf{A} + \mathbf{I}_3$.
2. Compute the diagonal degree matrix $\tilde{\mathbf{D}}$.
3. Compute the renormalized propagation matrix $\hat{\mathbf{A}} = \tilde{\mathbf{D}}^{-1/2} \tilde{\mathbf{A}} \tilde{\mathbf{D}}^{-1/2}$.

<details>
<summary>View Complete Worked Solution</summary>

**Step 1: Adjacency with Self-Loops**
$$\mathbf{A} = \begin{bmatrix} 0 & 1 & 1 \\ 1 & 0 & 1 \\ 1 & 1 & 0 \end{bmatrix}, \quad \tilde{\mathbf{A}} = \mathbf{A} + \mathbf{I}_3 = \begin{bmatrix} 1 & 1 & 1 \\ 1 & 1 & 1 \\ 1 & 1 & 1 \end{bmatrix}$$

**Step 2: Degree Matrix $\tilde{\mathbf{D}}$**
Each node now has degree $\tilde{d}_i = 1 + 1 + 1 = 3$:
$$\tilde{\mathbf{D}} = \begin{bmatrix} 3 & 0 & 0 \\ 0 & 3 & 0 \\ 0 & 0 & 3 \end{bmatrix}, \quad \tilde{\mathbf{D}}^{-1/2} = \begin{bmatrix} \frac{1}{\sqrt{3}} & 0 & 0 \\ 0 & \frac{1}{\sqrt{3}} & 0 \\ 0 & 0 & \frac{1}{\sqrt{3}} \end{bmatrix}$$

**Step 3: Normalized Adjacency $\hat{\mathbf{A}}$**
$$\hat{\mathbf{A}} = \tilde{\mathbf{D}}^{-1/2} \tilde{\mathbf{A}} \tilde{\mathbf{D}}^{-1/2} = \frac{1}{\sqrt{3}} \begin{bmatrix} 1 & 1 & 1 \\ 1 & 1 & 1 \\ 1 & 1 & 1 \end{bmatrix} \frac{1}{\sqrt{3}} = \begin{bmatrix} \frac{1}{3} & \frac{1}{3} & \frac{1}{3} \\ \frac{1}{3} & \frac{1}{3} & \frac{1}{3} \\ \frac{1}{3} & \frac{1}{3} & \frac{1}{3} \end{bmatrix}$$

**Interpretation:** On a fully connected symmetric graph with self-loops, Kipf-Welling propagation computes the exact uniform arithmetic average over all nodes in the clique.
</details>

---

> [!cheatsheet] GCN & GraphSAGE — Master Cheat Sheet
> ### 1. Kipf-Welling GCN
> - **Propagation Rule:** $\mathbf{H}^{(l+1)} = \sigma\!\left(\tilde{\mathbf{D}}^{-1/2}\tilde{\mathbf{A}}\tilde{\mathbf{D}}^{-1/2}\mathbf{H}^{(l)}\mathbf{W}^{(l)}\right)$, where $\tilde{\mathbf{A}} = \mathbf{A} + \mathbf{I}_N$.
> - **Edge Weight:** Each edge $(i, j)$ is scaled by $1 / \sqrt{\tilde{d}_i \tilde{d}_j}$, attenuating hub nodes.
>
> ### 2. GraphSAGE (Inductive)
> - **Update:** $\mathbf{h}_v^{(l)} = \sigma\!\left(\mathbf{W}^{(l)} \cdot [\mathbf{h}_v^{(l-1)} \parallel \operatorname{AGG}(\{\mathbf{h}_u^{(l-1)}, \forall u \in \mathcal{S}_l(v)\})]\right)$.
> - **Batch Cost:** Fanout $[S_1, \dots, S_L]$ bounds support nodes to $\mathcal{O}(B \prod_{l=1}^L S_l)$.
>
> ### 3. Production Checklist
> - [ ] Apply the renormalization trick ($\tilde{\mathbf{A}} = \mathbf{A} + \mathbf{I}_N$) to prevent eigenvalue $>1$ explosion
> - [ ] Cap per-layer neighbor fanout (e.g., `[25, 10]`) in `NeighborLoader` to prevent $\mathcal{O}(d^L)$ explosion
> - [ ] Use GraphSAGE (not full-batch GCN) when new nodes arrive at inference time

### Try It Live (Browser Python)

Run this pure-Python simulation comparing Kipf-Welling symmetric normalization against GraphSAGE fixed-fanout sampling on a 4-node hub graph:

```python
import math, random

adj = [[0, 1, 1, 1], [1, 0, 0, 0], [1, 0, 0, 0], [1, 0, 0, 0]]
A_tilde = [[adj[i][j] + (1 if i == j else 0) for j in range(4)] for i in range(4)]
deg_tilde = [sum(row) for row in A_tilde]
A_hat = [
    [A_tilde[i][j] / math.sqrt(deg_tilde[i] * deg_tilde[j]) for j in range(4)]
    for i in range(4)
]
feats = [1.0, 2.0, 4.0, 6.0]
gcn_out = [sum(A_hat[i][j] * feats[j] for j in range(4)) for i in range(4)]

random.seed(42)
sampled = random.sample([1, 2, 3], k=2)
sage_0 = 0.5 * feats[0] + 0.5 * (sum(feats[u] for u in sampled) / len(sampled))
print(f"GCN out: {[round(v, 4) for v in gcn_out]}")
print(f"GraphSAGE node 0 (sampled {sampled}): {sage_0:.4f}")
```

---

## Interview practice

### Scenario Drills

#### Question 1: GCN vs. GraphSAGE Structural Differences
**Interviewer:** *"Explain the mathematical difference between how Kipf-Welling GCN and GraphSAGE combine a node's own representation with its neighborhood representations. Why does this difference matter in graphs with heterophily?"*

**Candidate Model Answer:**
"**1. GCN Smoothing Combination:**  
In GCN, self-representation is incorporated by adding self-loops to the adjacency matrix prior to normalization:
$$\mathbf{h}_v^{(l+1)} = \sigma\left( \frac{1}{\tilde{d}_v} \mathbf{h}_v^{(l)} \mathbf{W} + \sum_{u \in \mathcal{N}(v)} \frac{1}{\sqrt{\tilde{d}_v \tilde{d}_u}} \mathbf{h}_u^{(l)} \mathbf{W} \right)$$
Notice that the node's own features and its neighbors' features are projected through the **exact same weight matrix $\mathbf{W}$** and summed together before non-linearity. The node's self-features are weighted by $\frac{1}{d_v + 1}$. If $d_v = 100$, the node's own feature contributes only $1\%$ to the combined signal; $99\%$ comes from neighbors.

**2. GraphSAGE Decoupled Concatenation:**  
GraphSAGE explicitly separates self-information from neighborhood context via vector concatenation:
$$\mathbf{h}_v^{(l+1)} = \sigma\left( \mathbf{W} \cdot \left[ \mathbf{h}_v^{(l)} \,\|\, \mathbf{h}_{\mathcal{N}(v)}^{(l+1)} \right] \right) = \sigma\left( \mathbf{W}_{\text{self}} \mathbf{h}_v^{(l)} + \mathbf{W}_{\text{neigh}} \mathbf{h}_{\mathcal{N}(v)}^{(l+1)} \right)$$
Here, the model learns **two independent parameter matrices**: $\mathbf{W}_{\text{self}}$ and $\mathbf{W}_{\text{neigh}}$.

**Why this matters in Heterophilic Graphs:**  
In heterophilic graphs (where connected nodes frequently belong to different classes, such as fraudsters interacting with legitimate users), neighbor features act as noise or adversarial distractors. 
- GCN is forced to average the node with its dissimilar neighbors using shared weights, causing catastrophic feature dilution.
- GraphSAGE can set $\mathbf{W}_{\text{neigh}} \approx \mathbf{0}$ while scaling $\mathbf{W}_{\text{self}}$, allowing the network to retain individual identity even when immersed in a hostile neighborhood."

---

#### Question 2: Graph Fourier Bases & Scalability
**Interviewer:** *"Why can't we use standard Fast Fourier Transform (FFT) algorithms to accelerate Graph Fourier Transforms to $\mathcal{O}(N \log N)$ time?"*

**Candidate Model Answer:**
"The classical 1D Fast Fourier Transform (Cooley-Tukey algorithm) achieves $\mathcal{O}(N \log N)$ complexity by exploiting the rigid algebraic symmetries of the **discrete translation operator** on a regular 1D Euclidean grid. On a regular lattice:
1. The adjacency matrix is a **circulant matrix**.
2. All circulant matrices are simultaneously diagonalized by the exact same discrete Fourier transform matrix $\mathbf{F}$, whose entries are the $N$-th roots of unity: $F_{jk} = \frac{1}{\sqrt{N}} e^{-2\pi i j k / N}$.
3. This rigid algebraic structure allows recursive divide-and-conquer factorizations into sub-problems of size $N/2$.

On an arbitrary non-Euclidean graph:
1. The adjacency and Laplacian matrices possess arbitrary irregular sparsity patterns with zero shift-invariance or circulant symmetry.
2. The eigenvectors $\mathbf{U}$ of the Graph Laplacian do not have closed-form roots-of-unity expressions; they are unstructured orthogonal matrices that depend entirely on the specific topology $\mathcal{E}$.
3. Because $\mathbf{U}$ has no shift symmetry, multiplying an arbitrary graph signal $\mathbf{x}$ by $\mathbf{U}^T$ requires a general dense matrix-vector product, which is fundamentally bounded by $\mathcal{O}(N^2)$ unless polynomial approximations (such as ChebNet or GCN) are utilized."

---

#### Question 3: Neighbor Explosion in Multi-Hop SAGE
**Interviewer:** *"If a graph has an average degree of $\bar{d} = 40$ and you train a 3-layer GraphSAGE network with sampling budgets $[S_1 = 20, S_2 = 20, S_3 = 20]$, calculate the number of node representations that must be computed for a batch of 1,024 root nodes. What happens if sampling is removed?"*

**Candidate Model Answer:**
"**With Neighborhood Sampling:**  
At each layer, every node samples at most $S_k$ neighbors:
- Seed batch size (Layer 3 targets): $B = 1,024$ nodes.
- Layer 2 nodes sampled: $1,024 \times S_3 = 1,024 \times 20 = 20,480$ nodes.
- Layer 1 nodes sampled: $20,480 \times S_2 = 20,480 \times 20 = 409,600$ nodes.
- Layer 0 (Input feature nodes): $409,600 \times S_1 = 409,600 \times 20 = 8,192,000$ nodes (worst-case without deduplication; typically $\sim 1.5\text{M}$ to $2\text{M}$ with node deduplication in dense graphs).
The memory requirement is strictly deterministic and bounded by the budget.

**Without Neighborhood Sampling:**  
With average degree $\bar{d} = 40$:
- Layer 2 nodes: $1,024 \times 40 = 40,960$ nodes.
- Layer 1 nodes: $40,960 \times 40 = 1,638,400$ nodes.
- Layer 0 nodes: $1,638,400 \times 40 = 65,536,000$ nodes.
However, in real-world scale-free graphs, degree distributions follow power laws ($P(k) \sim k^{-\gamma}$). A single hub node with degree $d = 200,000$ in the 2-hop neighborhood expands the computation to hundreds of millions of vertices, overflowing GPU VRAM instantly. Neighborhood sampling replaces this exponential catastrophe with a fixed, predictable memory ceiling."

---

### Quick-Fire Interview Questions

> [!interview]
> **Why did Kipf & Welling introduce the renormalization trick $\tilde{\mathbf{A}} = \mathbf{A} + \mathbf{I}_N$?**  
> The raw first-order Chebyshev operator $\mathbf{I}_N + \mathbf{D}^{-1/2}\mathbf{A}\mathbf{D}^{-1/2}$ has eigenvalues in $[0, 2]$, which causes activations and gradients to explode when stacked across layers. Replacing it with $\tilde{\mathbf{D}}^{-1/2}\tilde{\mathbf{A}}\tilde{\mathbf{D}}^{-1/2}$ keeps the spectral radius bounded and injects self-loops.

> [!interview]
> **When must you choose GraphSAGE over standard GCN?**  
> Whenever the graph is too large to fit full-batch $\hat{\mathbf{A}}$ in GPU memory, or when the workload is inductive (new nodes/edges continuously appear in production and must be embedded without retraining).

> [!interview]
> **How do bipartite Message Flow Graphs (MFGs) speed up GraphSAGE?**  
> Instead of running convolutions on all nodes at every layer, MFGs store only the sampled source-to-target bipartite edges needed at each hop, shrinking intermediate activation tensors layer by layer toward the target seed batch.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question GCN & GraphSAGE Quiz](/practice/quiz/nn05-02-gcn-and-graphsage/).

<details>
<summary><strong>1. What is the time complexity bottleneck of early Spectral CNNs (Bruna et al.)?</strong></summary>

$\mathcal{O}(N^3)$ for computing the full eigendecomposition of the Graph Laplacian $\mathbf{L}$.
</details>

<details>
<summary><strong>2. In GCN, what edge weight multiplies the message between node $i$ and neighbor $j$?</strong></summary>

$1 / \sqrt{\tilde{d}_i \tilde{d}_j}$, where $\tilde{d}_i = d_i + 1$ includes the self-loop.
</details>

<details>
<summary><strong>3. Why does GraphSAGE concatenate $\mathbf{h}_v^{(l-1)}$ with $\mathbf{h}_{\mathcal{N}(v)}^{(l)}$?</strong></summary>

It acts as a learned skip connection, preserving the node's own features separately from its aggregated neighborhood.
</details>

<details>
<summary><strong>4. With fanout $[25, 10]$ and batch size $512$, what is the worst-case 2-hop neighbor expansion?</strong></summary>

$512 \times 25 \times 10 = 128{,}000$ 2-hop node fetches (before deduplication).
</details>

<details>
<summary><strong>5. Why does an LSTM aggregator in GraphSAGE require random neighbor permutations?</strong></summary>

Because LSTMs are order-sensitive sequence models, whereas graph neighborhoods are unordered sets.
</details>

<details>
<summary><strong>6. True or False: Full-batch GCN can embed a brand-new unseen node without updating the global normalized adjacency matrix.</strong></summary>

False: full-batch GCN is transductive over a fixed adjacency matrix.
</details>

## References

- [Kipf & Welling (2017), *Semi-Supervised Classification with Graph Convolutional Networks*](https://arxiv.org/abs/1609.02907)
- [Dosovitskiy et al. (2020), *An Image is Worth 16x16 Words: Vision Transformers*](https://arxiv.org/abs/2010.11929)
- [Radford et al. (2021), *Learning Transferable Visual Models From Natural Language Supervision (CLIP)*](https://arxiv.org/abs/2103.00020)

## Summary

- **From Spectral to Spatial:** First-order Chebyshev approximation turns $\mathcal{O}(N^3)$ spectral filtering into $\mathcal{O}(M)$ localized GCN message passing.
- **Symmetric Normalization:** $\tilde{\mathbf{D}}^{-1/2}\tilde{\mathbf{A}}\tilde{\mathbf{D}}^{-1/2}$ bounds the spectrum and prevents high-degree hubs from overwhelming neighbors.
- **Inductive Scaling:** GraphSAGE replaces full-neighborhood aggregation with fixed-fanout sampling and learned aggregators, bounding memory to $\mathcal{O}(B \prod S_l)$.
- **Self-Feature Preservation:** Concatenating $\mathbf{h}_v^{(l-1)}$ with $\mathbf{h}_{\mathcal{N}(v)}^{(l)}$ protects node identity during aggregation.

[$\leftarrow$ Previous Module: Message Passing Neural Networks](../01-message-passing-neural-networks-mpnn/README.md) | [Track Overview](../README.md) | [Next Module: Graph Attention Networks (GAT) $\rightarrow$](../03-graph-attention-networks-gat/README.md)
