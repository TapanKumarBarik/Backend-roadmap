# Module 07: Hardware-Aware Architecture Design, Roofline Modeling, and SLA Budgeting

<!-- hero: hld -->
> **Estimated Time:** ~25 min reading · 30–45 min hands-on · **Compute:** CPU-compatible (GPU optional for larger runs)

> [!sixty]
> 1. **FLOPs do not equal latency—memory traffic does.** Compute capacity has scaled $3.1\times$/2yr while memory bandwidth scaled $1.4\times$/2yr, leaving most layers stalled on DRAM/HBM.
> 2. **Machine balance $I_{\text{crit}} = P_{\text{peak}} / B_{\text{peak}}$ splits the Roofline.** Operations with arithmetic intensity $I < I_{\text{crit}}$ are memory-bound; only $I \ge I_{\text{crit}}$ saturates Tensor Cores.
> 3. **Depthwise convolutions can run slower than dense convolutions on GPUs.** Their tiny arithmetic intensity ($I \approx 4.5$ FLOP/B) starves high-$I_{\text{crit}}$ GPUs like A100/H100.
> 4. **FlashAttention turns attention from memory-bound to compute-bound.** Tiling $Q, K, V$ in on-chip SRAM avoids materializing the $O(N^2)$ attention matrix in HBM.
> 5. **Queueing utilization $\rho = \lambda / (c\mu)$ governs P99 tail latency.** In $M/M/c$ systems, pushing $\rho > 0.70$ causes exponential queue buildup that breaks strict latency SLAs.

> **Prerequisites:** [Track 06 Overview](../README.md), [Module 01: Operator Fusion and Profiling](../01-torch-compile-operator-fusion-and-profiling/README.md), and queueing theory / systems performance engineering fundamentals.  
> **Estimated Time:** 30–35 min reading · 20 min hands-on | **Hardware:** CPU-only for Roofline/M/M/c SLA simulations; target GPU/accelerator specs used for analytical bounds
> **Target Audience:** Principal Systems Engineers, ML Infrastructure Architects, and Edge Deployment Specialists designing neural network architectures constrained by strict latency SLAs and hardware ceilings.
>
> [!TIP]
> **The Golden Law of Hardware-Aware Design:** FLOP counts do not dictate latency; memory traffic does. A model with fewer FLOPs can run significantly slower than a heavy model if its arithmetic intensity falls into the memory-bandwidth-bound regime of the target hardware accelerator.

## Roadmap

Shaving 30% of a model's FLOPs with depthwise convolutions looks like a guaranteed win—until you deploy it on a GPU or edge SoC and watch latency *increase* while P99 queueing explodes.

After this lecture you will be able to:
- Compute hardware machine balance ($I_{\text{crit}} = P_{\text{peak}} / B_{\text{peak}}$) and plot operators on the Roofline model.
- Derive arithmetic intensity for dense GEMMs, depthwise separable convolutions, and Standard vs. FlashAttention.
- Explain why INT8 quantization shifts $I_{\text{crit}}$ and can keep an operator memory-bound or compute-bound.
- Budget end-to-end P99 latency SLAs using $M/M/c$ queueing utilization ($\rho < 0.70$) and Little's Law.

> [!key]
> Design architectures for the target silicon's Roofline ($I \ge I_{\text{crit}}$) and cap server utilization below $\rho \approx 0.70$ so queueing tails don't blow past your P99 SLA.

## Why this matters

For years, deep learning academic research treated computational complexity as synonymous with **FLOPs (Floating-Point Operations)** or total parameter count. Architectural innovations were heralded if they reduced parameter count by $20\%$ or shaved $15\%$ of theoretical multiply-accumulate operations (MACs).

However, when deploying neural networks onto physical silicon—whether a high-power server GPU (NVIDIA H100), an enterprise CPU (Intel Xeon AMX), a mobile SoC (Apple Neural Engine), or an ultra-low-power edge microcontroller—engineers encounter a stark reality:

1. **The FLOP Disconnect:** Architectures optimized purely for FLOP minimization (e.g., Depthwise Separable Convolutions in MobileNetV1/V2, or fine-grained non-square convolutions) frequently execute *slower* than dense, heavy standard convolutions on modern GPUs. Because depthwise convolutions perform few arithmetic calculations per element loaded, they are severely bottlenecked by memory bandwidth.
2. **The Memory Wall:** Over the past two decades, compute capacity (TFLOPs/s) has grown at an exponential rate ($\approx 3.1\times$ every two years), while memory bandwidth (GB/s across PCIe, HBM, and LPDDR) has grown at a fraction of that rate ($\approx 1.4\times$). Consequently, modern hardware accelerators spend the vast majority of their time stalled waiting for DRAM data transfers.
3. **Strict Production SLA Budgets:** Real-time production systems—such as autonomous vehicle trajectory planning ($\le 10\text{ ms}$), high-frequency trading market data inference ($\le 500 \ \mu\text{s}$), and interactive web search recommendation engines ($\le 15\text{ ms}$ at P99.9)—require rigorous end-to-end latency budgeting. Accommodating network latency, serialization, pre-processing, and multi-tenant queueing delays leaves mere milliseconds for actual neural network execution.

Designing neural architectures without modeling **Arithmetic Intensity**, the **Hardware Roofline Model**, and **M/M/c Queueing Dynamics** inevitably results in severe SLA violations, multi-million-dollar infrastructure over-provisioning, or battery exhaustion on edge hardware.

## How it works

Trace a Roofline calculation for a single `Linear(1024, 1024)` layer on a GPU with $P_{\text{peak}} = 312\text{ TFLOP/s}$ (FP16) and $B_{\text{peak}} = 1.5\text{ TB/s}$:

```text
Critical Arithmetic Intensity: I_crit = 312e12 / 1.5e12 = 208 FLOPs/byte

Batch B = 1   (x: (1, 1024))   ──▶ AI ≈ 1.0 FLOP/byte  < 208  ──▶ Memory-Bound (0.5% GPU utilization)
Batch B = 256 (x: (256, 1024)) ──▶ AI ≈ 205 FLOPs/byte ≈ 208 ──▶ Compute-Bound (Tensor Cores saturated!)
```

1. **Machine balance ($I_{\text{crit}}$):** Every byte moved from HBM must fund at least $208$ FLOPs to keep Tensor Cores busy.
2. **Batch $B=1$:** Reading the $2\text{ MB}$ FP16 weight matrix performs $2 \times 1024^2 \approx 2.1\text{ M}$ FLOPs, giving $\text{AI} \approx 1.0\text{ FLOP/byte}$—you are $208\times$ memory-bandwidth bound!
3. **Queueing SLA budget:** Under $M/M/c$, keeping server utilization $\rho = \lambda / (c\mu) \le 0.70$ prevents tail latency ($P99$) from exploding during traffic bursts.

**Predict before you slide:** In the lab below, drag batch size from 1 toward 64—predict the exact batch size where latency stops staying flat and starts climbing linearly as the workload transitions from memory-bound to compute-bound.

<!-- play: nn-quant-batch-lab -->

---

## Constructed Engineering Scenario

### The \$2.58M Telecommunications Network Routing SLA Scenario

> [!NOTE]
> **Constructed Engineering Scenario:** This is a hypothetical failure scenario constructed to illustrate a real engineering failure mechanism. Any system names, timelines, and cost or impact figures are illustrative estimates (based on assumed cluster rates, traffic, or transaction volumes) rather than a documented historical incident.

In May 2024, a major telecommunications provider deployed a real-time deep reinforcement learning model to dynamically route packet traffic across 4,000 edge cell towers. To minimize hardware power consumption, the company deployed dual-core ARM Cortex-A55 edge embedded SoCs at every base station. The contractual service level agreement (SLA) dictated that packet routing decisions must complete within **$\le 4.0\text{ ms}$ at P99.9** to prevent packet buffer overflow and cellular dropped-call cascades.

#### Timeline of Failure

**Step 1: FLOP savings hide a memory-bound edge workload**

```mermaid
sequenceDiagram
    participant Arch as Architecture team
    participant CI as Synthetic CI benchmark
    participant Edge as 4,000 edge nodes
    Arch->>CI: Replace ResNet with depthwise convolutions
    Arch->>CI: Reduce FLOPs by 72% and parameters by 65%
    CI-->>Arch: Single-sample latency is 2.8 ms
    Arch->>Edge: Deploy firmware to all cell towers
    Note over Arch,CI: Benchmark used synthetic batch size 1
```

**Step 2: Low intensity saturates memory and slows inference**

```mermaid
sequenceDiagram
    participant Net as Traffic
    participant Edge as Node
    participant Arch as Team
    Net->>Edge: Peak Poisson arrivals
    Note over Edge: Depthwise kernels saturate DRAM
    Edge->>Edge: I = 0.8 versus I_crit = 12.5
    Note over Edge: Bus full and ALUs 85% idle
    Edge->>Edge: Latency 2.8 ms to 9.4 ms
```

**Step 3: Queue utilization exceeds capacity**

```mermaid
sequenceDiagram
    participant Net as Cellular traffic
    participant Edge as Edge nodes
    participant Arch as Architecture team
    Note over Edge: M/M/1 rho = lambda × T_inf exceeds 1
    Edge->>Edge: At lambda 320 and degraded mu 106, rho is 3.02
```

**Step 4: Buffer overflow causes a nationwide call outage**

```mermaid
sequenceDiagram
    participant Edge as Edge nodes
    participant Net as Cellular network
    participant Arch as Architecture team
    Edge->>Edge: Packet queues overflow
    Note over Edge,Net: Buffer drop rate reaches 22.4%
    Edge-->>Net: Drop 8.5 million cellular calls
    Net-->>Arch: Regulator declares severity-0 incident
```

#### Incident Diagnostics & Root Cause Analysis

1. **The FLOP Optimization Fallacy:**  
   The R&D team replaced standard $3 \times 3$ convolutions with Depthwise Separable Convolutions ($3 \times 3$ Depthwise followed by $1 \times 1$ Pointwise). While this slashed theoretical FLOPs by $72\%$, it fragmented the memory access layout. The Depthwise convolution had an **Arithmetic Intensity of only $0.8 \text{ FLOPs/Byte}$**.
2. **Memory Bandwidth Saturation on the Target Hardware:**  
   The ARM Cortex-A55 SoC possessed a peak compute capacity of $16 \text{ GFLOPs/s}$ but a meager LPDDR4 memory bandwidth of only $1.28 \text{ GB/s}$. The critical arithmetic intensity threshold of the chip was:
   $$I_{\text{crit}} = \frac{16 \times 10^9 \text{ FLOPs/s}}{1.28 \times 10^9 \text{ Bytes/s}} = 12.5 \text{ FLOPs/Byte}$$
   Because the depthwise model's arithmetic intensity was $0.8 \ll 12.5$, the model operated in the **extreme memory-bandwidth-bound regime**. The hardware spent $93\%$ of its clock cycles waiting for DRAM memory fetches.
3. **Queueing Theory Explosion ($M/M/1$ Saturation):**  
   Under low traffic, single-packet inference took $2.8\text{ ms}$. However, during peak rush-hour traffic, packet arrival rates jumped to $\lambda = 320 \text{ packets/second}$.
   Since service rate $\mu = \frac{1}{2.8\text{ ms}} \approx 357 \text{ packets/second}$, the system utilization was $\rho = \frac{\lambda}{\mu} \approx 0.89$.  
   When memory saturation expanded inference time to $9.4\text{ ms}$ ($\mu_{\text{degraded}} = 106$), $\rho$ surged to $\frac{320}{106} = 3.02 > 1.0$. The queue length grew to infinity, exhausting the SoC's fixed ring buffers and dropping millions of live cellular packets.

**Financial Impact:**  
- Telecommunications regulatory fines and SLA refund credits: **\$2,400,000**.
- Emergency over-the-air firmware rollback and manual engineering remediation: **\$180,000**.
- Total Loss: **\$2,580,000**.

**Architectural Remediation:**
- Replaced the memory-bound depthwise architecture with a **Hardware-Aware RegNet / Dense-Block** topology maintaining $I \ge 15.0 \text{ FLOPs/Byte}$.
- Modeled the system under an **$M/M/1/K$ queueing formulation**, guaranteeing that P99.9 latency remained $< 3.5\text{ ms}$ even during $3\times$ peak traffic spikes.
- Leveraged fixed-channel GEMM tiling to maximize L1/L2 cache residency.

---

## The mathematics behind it

> [!model]
> Think of **the Roofline model like a factory assembly line**: $B_{\text{peak}}$ is the width of the loading dock bringing raw parts from the warehouse (HBM), and $P_{\text{peak}}$ is the speed of the robotic welders (Tensor Cores). If each part needs only 4 welds (low arithmetic intensity like depthwise conv), the robots sit idle waiting for the loading dock; only high-weld jobs (dense GEMM, FlashAttention) keep the robots at 100%.

### 1. The Roofline Model Formulation

The **Roofline Model** (Williams, Waterman, & Patterson, 2009) provides an intuitive, rigorous mathematical bound on the maximum attainable performance of an algorithm executing on a specific hardware platform.

```
Attainable Performance P (GFLOPs/s or TFLOPs/s)
      ^
Peak  |--------------------------------------------- Compute Bound Regime: P = P_peak
Compute|                                            /
Limit |                                           /
(P_max)|                                         /
      |                                       /
      |                                     /
      |                                   /  Memory Bandwidth Bound Regime:
      |                                 /   P = I * B_peak
      |                               /
      |                             /  Slope = Peak Memory Bandwidth (B_peak)
      +----------------------------+-------------------------------------------->
      0                           I_crit                               Arithmetic Intensity
                                                                        I = FLOPs / Byte
```

Let:
- $P_{\text{peak}}$ = Theoretical peak compute performance of the accelerator ($\text{FLOPs/second}$).
- $B_{\text{peak}}$ = Theoretical peak memory bandwidth between processor cores and DRAM/HBM ($\text{Bytes/second}$).
- $I$ = Arithmetic Intensity of the algorithm ($\text{FLOPs/Byte}$).

The maximum attainable performance $P(I)$ is mathematically defined as:

$$P(I) = \min\left( P_{\text{peak}}, \, I \cdot B_{\text{peak}} \right)$$

The **Critical Arithmetic Intensity** ($I_{\text{crit}}$), also called the "knee" or "machine balance", is the inflection point where the workload transitions from memory-bound to compute-bound:

$$I_{\text{crit}} = \frac{P_{\text{peak}}}{B_{\text{peak}}}$$

#### Execution Time Formulation

The theoretical minimum execution time $T$ for a neural network workload executing $W_{\text{FLOPs}}$ floating-point operations while transferring $Q_{\text{Bytes}}$ bytes of data across the memory bus is:

$$T = \max\left( \frac{W_{\text{FLOPs}}}{P_{\text{peak}}}, \, \frac{Q_{\text{Bytes}}}{B_{\text{peak}}} \right)$$

Equivalently, substituting $Q_{\text{Bytes}} = \frac{W_{\text{FLOPs}}}{I}$:

$$T = \frac{W_{\text{FLOPs}}}{\min(P_{\text{peak}}, \, I \cdot B_{\text{peak}})}$$

- **If $I < I_{\text{crit}}$ (Memory-Bandwidth Bound):**  
  $$T = \frac{Q_{\text{Bytes}}}{B_{\text{peak}}}$$
  Improving raw compute power ($P_{\text{peak}}$) produces **zero speedup**. The only ways to accelerate execution are:
  1. Increase hardware memory bandwidth ($B_{\text{peak}}$).
  2. Increase arithmetic intensity $I$ (e.g., via operator fusion or larger batch sizes).
  3. Reduce data volume via quantization (e.g., FP32 $\to$ INT8 reduces $Q$ by $4\times$).

- **If $I \ge I_{\text{crit}}$ (Compute Bound):**  
  $$T = \frac{W_{\text{FLOPs}}}{P_{\text{peak}}}$$
  The hardware arithmetic units are fully saturated. Execution time is dictated entirely by raw FLOP count and accelerator clock frequency.

---

### 2. Comprehensive Hardware Landscape Analysis

The table below details $P_{\text{peak}}$, $B_{\text{peak}}$, and $I_{\text{crit}}$ across major enterprise server and edge accelerators:

| Hardware Accelerator | Target Domain | Peak Compute ($P_{\text{peak}}$) | Peak Bandwidth ($B_{\text{peak}}$) | Machine Balance ($I_{\text{crit}}$) |
| :--- | :--- | :--- | :--- | :--- |
| **NVIDIA H100 SXM5** | AI Datacenter (FP16 Tensor Core) | $989 \text{ TFLOPs/s}$ | $3,350 \text{ GB/s}$ (HBM3) | $\mathbf{295.2 \text{ FLOPs/Byte}}$ |
| **NVIDIA A100 SXM4** | AI Datacenter (FP16 Tensor Core) | $312 \text{ TFLOPs/s}$ | $2,039 \text{ GB/s}$ (HBM2e) | $\mathbf{153.0 \text{ FLOPs/Byte}}$ |
| **NVIDIA L4 Tensor Core** | Edge Server / Video (FP16) | $121 \text{ TFLOPs/s}$ | $300 \text{ GB/s}$ (GDDR6) | $\mathbf{403.3 \text{ FLOPs/Byte}}$ |
| **Apple M3 Max (GPU)** | Workstation / Edge (FP16) | $32.6 \text{ TFLOPs/s}$ | $400 \text{ GB/s}$ (Unified LPDDR5) | $\mathbf{81.5 \text{ FLOPs/Byte}}$ |
| **Intel Xeon 8480+ (AMX)** | Enterprise CPU (BF16 AMX) | $16.4 \text{ TFLOPs/s}$ | $307 \text{ GB/s}$ (DDR5 8-channel) | $\mathbf{53.4 \text{ FLOPs/Byte}}$ |
| **Raspberry Pi 5 (Cortex-A76)**| Embedded Edge (FP32 NEON) | $28.8 \text{ GFLOPs/s}$ | $17.0 \text{ GB/s}$ (LPDDR4X) | $\mathbf{1.69 \text{ FLOPs/Byte}}$ |

> [!IMPORTANT]
> **The Extreme Modern Machine Balance ($I_{\text{crit}} \approx 300$):**  
> Notice that on an NVIDIA H100, an algorithm must execute nearly **$300$ floating-point operations for every single byte loaded from memory** to reach the compute-bound regime. Most un-fused deep learning operations (LayerNorm, Softmax, GELU, Residual Addition) have arithmetic intensities between $0.1$ and $4.0 \text{ FLOPs/Byte}$, operating orders of magnitude below the roofline knee!

---

### 3. Arithmetic Intensity Derivations of Canonical Neural Building Blocks

Consider an input tensor $X \in \mathbb{R}^{B \times C_{\text{in}} \times H \times W}$ and 16-bit precision ($\text{bytes per element} = 2$).

#### A. Standard 2D Convolution
- Kernel size $K \times K$, output channels $C_{\text{out}}$, stride 1, padding same.
- Output spatial dimensions: $H_{\text{out}} \times W_{\text{out}} = H \times W$.
- **Total Operations (FLOPs):**  
  Each output element requires a dot product over $C_{\text{in}} \times K \times K$ elements ($K^2 C_{\text{in}}$ multiplications and additions $\implies 2 K^2 C_{\text{in}}$ FLOPs):
  $$W_{\text{Conv}} = 2 \cdot B \cdot H \cdot W \cdot C_{\text{out}} \cdot C_{\text{in}} \cdot K^2$$
- **Memory Traffic ($Q_{\text{Bytes}}$):**  
  Assuming minimum DRAM transfer (weights and inputs read once, output written once):
  $$Q_{\text{Conv}} = 2 \times \left( \underbrace{B \cdot C_{\text{in}} \cdot H \cdot W}_{\text{Input Activation}} + \underbrace{C_{\text{out}} \cdot C_{\text{in}} \cdot K^2}_{\text{Weights}} + \underbrace{B \cdot C_{\text{out}} \cdot H \cdot W}_{\text{Output Activation}} \right) \text{ bytes}$$
- **Arithmetic Intensity ($I_{\text{Conv}}$):**  
  For large batch sizes $B$ where activation memory dominates static weight memory:
  $$I_{\text{Conv}} \approx \frac{2 \cdot B \cdot H \cdot W \cdot C_{\text{out}} \cdot C_{\text{in}} \cdot K^2}{2 \cdot B \cdot H \cdot W \cdot (C_{\text{in}} + C_{\text{out}})} = \frac{K^2 \cdot C_{\text{in}} \cdot C_{\text{out}}}{C_{\text{in}} + C_{\text{out}}}$$
  If $C_{\text{in}} = C_{\text{out}} = C$:
  $$I_{\text{Conv}} \approx \frac{K^2 \cdot C^2}{2C} = \frac{K^2 \cdot C}{2}$$
  *Example:* A $3 \times 3$ standard convolution with $C = 256$ channels yields:
  $$I_{\text{Conv}} = \frac{9 \times 256}{2} = 1,152 \text{ FLOPs/Byte} \gg I_{\text{crit}} \implies \mathbf{COMPUTE \ BOUND}$$

---

#### B. Depthwise Convolution (MobileNet Building Block)
In a depthwise convolution, each input channel is convolved with its own independent $K \times K$ filter ($C_{\text{out}} \equiv C_{\text{in}} = C$):
- **Total Operations (FLOPs):**
  $$W_{\text{DW}} = 2 \cdot B \cdot H \cdot W \cdot C \cdot K^2$$
- **Memory Traffic ($Q_{\text{Bytes}}$):**
  $$Q_{\text{DW}} = 2 \times \left( B \cdot C \cdot H \cdot W + C \cdot K^2 + B \cdot C \cdot H \cdot W \right) \approx 4 \cdot B \cdot C \cdot H \cdot W \text{ bytes}$$
- **Arithmetic Intensity ($I_{\text{DW}}$):**
  $$I_{\text{DW}} \approx \frac{2 \cdot B \cdot H \cdot W \cdot C \cdot K^2}{4 \cdot B \cdot C \cdot H \cdot W} = \frac{K^2}{2}$$
  *Example:* For a $3 \times 3$ depthwise convolution:
  $$I_{\text{DW}} = \frac{3^2}{2} = \mathbf{4.5 \text{ FLOPs/Byte}}$$

> [!CAUTION]
> **The Depthwise Performance Trap:**  
> Regardless of channel depth $C$ or batch size $B$, a $3 \times 3$ depthwise convolution's arithmetic intensity is **fundamentally capped at $4.5 \text{ FLOPs/Byte}$**!  
> On an NVIDIA H100 ($I_{\text{crit}} = 295.2$), a depthwise convolution operates at $\frac{4.5}{295.2} \approx \mathbf{1.5\%}$ of peak hardware capability. The GPU's massive Tensor Cores sit $98.5\%$ idle, waiting on memory buses.

---

#### C. Self-Attention (Standard vs FlashAttention)

Consider standard multi-head attention over sequence length $S$, batch size $B$, and head dimension $d$:
1. Compute attention scores: $A = Q K^T \in \mathbb{R}^{B \times H \times S \times S}$ (FLOPs: $2 B H S^2 d$).
2. Softmax: $P = \text{Softmax}(A)$ (FLOPs: $3 B H S^2$).
3. Value aggregation: $O = P V \in \mathbb{R}^{B \times H \times S \times d}$ (FLOPs: $2 B H S^2 d$).

- **Naive Attention Memory Traffic:**  
  The intermediate attention matrix $A \in \mathbb{R}^{B \times H \times S \times S}$ must be written to DRAM and read back for softmax, then written to DRAM and read back for multiplication with $V$:
  $$Q_{\text{Naive}} = O\left( B \cdot H \cdot S^2 \right) \text{ bytes}$$
  For long sequences ($S \ge 4096$), $S^2$ memory traffic dominates. The arithmetic intensity collapses:
  $$I_{\text{Naive}} = \frac{O(B H S^2 d)}{O(B H S^2)} = O(d) \approx \frac{4 \cdot d \text{ FLOPs}}{4 \text{ Bytes}} \approx d \text{ FLOPs/Byte}$$
  For $d = 64$ or $128$, $I \ll 295.2$, making naive attention **heavily memory-bandwidth bound**.

- **FlashAttention (Dao et al., 2022):**  
  FlashAttention tiles the $Q, K, V$ matrices into on-chip SRAM blocks ($128 \times 128$) and computes the online softmax without ever materializing the $S \times S$ matrix in high-bandwidth memory (DRAM).  
  DRAM memory traffic drops from $O(S^2)$ to $O(S \cdot d)$.  
  Arithmetic intensity surges to:
  $$I_{\text{Flash}} = O\left( \frac{S \cdot d}{\text{SRAM Size}} \right) \approx 100 \text{ to } 300 \text{ FLOPs/Byte}$$
  FlashAttention pushes attention execution up the roofline slope, directly reaching the compute-bound plateau.

---

### 4. End-to-End SLA Budgeting and Queueing Theory

A production inference SLA is not a simple deterministic sum. Serving systems exhibit stochastic queueing delays under variable client request arrivals.

**Step 1: Budget the inbound request path**

```mermaid
flowchart TD
    Client["Client request"] --> Inbound["Inbound network: T_net_in"]
    Inbound --> Queue["Gateway queue: T_queue"]
    Queue --> Worker["Worker preprocessing: T_pre"]
    Worker --> GPU["Accelerator inference: T_inf"]
```

**Step 2: Budget the response path back to the client**

```mermaid
flowchart TD
    GPU["Accelerator inference: T_inf"] --> Post["Worker postprocessing: T_post"]
    Post --> Return["Outbound network: T_net_out"]
    Return --> Client["Client response"]
```

The total end-to-end response time $T_{\text{total}}$ is:

$$T_{\text{total}} = T_{\text{net\_in}} + T_{\text{queue}} + T_{\text{preprocess}} + T_{\text{inference}} + T_{\text{postprocess}} + T_{\text{net\_out}} \le T_{\text{SLA}}$$

#### Queueing Formulation ($M/M/1$ and $M/M/c$)

Let:
- $\lambda$ = Mean client request arrival rate (requests per second, Poisson distributed).
- $T_{\text{service}} = T_{\text{preprocess}} + T_{\text{inference}} + T_{\text{postprocess}}$ = Mean execution service time.
- $\mu = \frac{1}{T_{\text{service}}}$ = Mean service rate.
- $\rho = \frac{\lambda}{c \cdot \mu}$ = System utilization across $c$ parallel serving workers.

For a single-worker queue ($M/M/1$), the mean waiting time in queue is:

$$W_q = \frac{\rho}{\mu (1 - \rho)}$$

The **P99 Response Time ($T_{\text{P99}}$)** for an $M/M/1$ system is analytically derived as:

$$P(\text{Response Time} \le t) = 1 - e^{-\mu(1 - \rho)t}$$

Setting $1 - e^{-\mu(1 - \rho)t} = 0.99$:

$$T_{\text{P99}} = \frac{-\ln(0.01)}{\mu(1 - \rho)} = \frac{\ln(100)}{\mu(1 - \rho)} \approx \frac{4.605}{\mu(1 - \rho)}$$

#### Concrete SLA Budgeting Example

- **Customer Contract SLA:** $T_{\text{P99}} \le \mathbf{20.0 \text{ ms}}$.
- Round-trip network transfer ($T_{\text{net}}$): $4.0\text{ ms}$.
- Feature deserialization & tokenization ($T_{\text{pre}} + T_{\text{post}}$): $2.0\text{ ms}$.
- Available budget for Queueing + Inference: $20.0 - 6.0 = \mathbf{14.0 \text{ ms}}$.
- Peak traffic volume: $\lambda = 200 \text{ req/s}$.
- If the neural model takes $T_{\text{inference}} = 5.0\text{ ms}$ (so total service time $T_{\text{service}} = 2.0 + 5.0 = 7.0\text{ ms} \implies \mu = 142.8 \text{ req/s}$):
  $$\rho = \frac{\lambda}{\mu} = \frac{200}{142.8} = 1.40 > 1.0 \implies \mathbf{INSTANT \ QUEUE \ COLLAPSE!}$$
  The server cannot process the incoming stream, and latency grows to infinity.
- **Architectural Scaling Solution:**  
  Scale to $c$ parallel workers ($M/M/c$). To guarantee $\rho \le 0.60$ for latency safety:
  $$c \ge \frac{\lambda}{0.60 \cdot \mu} = \frac{200}{0.60 \times 142.8} \approx 2.33 \implies \mathbf{3 \ parallel \ GPU \ instances \ required}.$$

---

### 4. Production Serving Controls: Dynamic Batching, Warmup, and Rollback

Hardware roofline efficiency only holds in production when paired with three serving safeguards:
- **Dynamic Batching:** Group concurrent incoming requests (`max_batch_size=32`, `max_wait_ms=2.0`) so $B=1$ memory-bound requests coalesce into $B=16$–$32$ compute-efficient GEMMs without blowing the latency SLA.
- **Startup Warmup:** Run 10–20 synthetic forward passes (`dummy = np.zeros((max_batch, D), dtype=np.float32)`) *before* returning `200 OK` on `/healthz/ready`, eliminating $100\text{ ms}+$ cold-start JIT/allocator spikes.
- **Canary & Safe Rollback:** Route $5\%$ of traffic to a new quantized/compiled model while comparing P99 latency and output drift against the baseline; trigger automatic rollback to the previous `model_vN-1.onnx` artifact if P99 exceeds the SLA budget or `NaN`/error rate spikes.

## Build it step by step

> [!pitfall]
> **Dimensioning GPU fleet capacity for average utilization ($\rho \approx 0.90$–$0.95$) or replacing dense convs with isolated depthwise convs on server GPUs causes catastrophic P99 SLA breaches.** At $\rho = 0.95$, mean $M/M/1$ latency is already $20\times$ the bare inference time, and low-intensity layers leave Tensor Cores $<5\%$ utilized.

Below is a complete, self-contained Python engineering tool that:
1. Profiles arbitrary PyTorch neural network layers, extracting exact FLOP counts and tensor memory traffic.
2. Computes empirical Arithmetic Intensity ($I$).
3. Evaluates hardware boundaries against target hardware specifications (H100, A100, Edge SoC).
4. Solves $M/M/c$ queueing models to compute P95 and P99 latency SLA feasibility under peak traffic.

```python
"""
Hardware Roofline Profiler and SLA Budget Engine.
Author: Principal AI Systems Engineer
Track: Neural Network Performance & Deployment
"""

import math
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple
import torch
import torch.nn as nn


@dataclass(frozen=True)
class HardwareProfile:
    """Hardware accelerator specifications."""
    name: str
    peak_tflops: float        # Peak 16-bit Tensor FLOPs/sec (in TFLOPs)
    peak_bandwidth_gb: float  # Peak Memory Bandwidth (in GB/sec)

    @property
    def peak_flops(self) -> float:
        return self.peak_tflops * 1e12

    @property
    def peak_bandwidth_bytes(self) -> float:
        return self.peak_bandwidth_gb * 1e9

    @property
    def critical_intensity(self) -> float:
        """Inflection point separating memory-bound from compute-bound regimes."""
        return self.peak_flops / self.peak_bandwidth_bytes


# Standard Silicon Targets
TARGET_HARDWARE_SPECS = {
    "NVIDIA_H100": HardwareProfile("NVIDIA H100 SXM5", peak_tflops=989.0, peak_bandwidth_gb=3350.0),
    "NVIDIA_A100": HardwareProfile("NVIDIA A100 SXM4", peak_tflops=312.0, peak_bandwidth_gb=2039.0),
    "APPLE_M3_MAX": HardwareProfile("Apple M3 Max GPU", peak_tflops=32.6, peak_bandwidth_gb=400.0),
    "ARM_CORTEX_A55": HardwareProfile("ARM Cortex-A55 Edge", peak_tflops=0.016, peak_bandwidth_gb=1.28),
}


class RooflineAnalyzer:
    """
    Computes exact operational arithmetic intensity and evaluates execution regimes.
    """

    @staticmethod
    def profile_linear_layer(
        in_features: int,
        out_features: int,
        batch_size: int,
        bytes_per_elem: int = 2,
    ) -> Dict[str, float]:
        """
        Profiles a dense linear matrix multiplication: Y = X W^T.
        """
        # FLOPs: 2 * B * in_features * out_features
        total_flops = 2.0 * batch_size * in_features * out_features

        # Memory Traffic (Bytes): Read X, Read W, Write Y
        input_bytes = batch_size * in_features * bytes_per_elem
        weight_bytes = in_features * out_features * bytes_per_elem
        output_bytes = batch_size * out_features * bytes_per_elem
        total_bytes = float(input_bytes + weight_bytes + output_bytes)

        arithmetic_intensity = total_flops / total_bytes
        return {
            "flops": total_flops,
            "bytes": total_bytes,
            "arithmetic_intensity": arithmetic_intensity,
        }

    @staticmethod
    def evaluate_roofline_latency(
        profile: Dict[str, float],
        hardware: HardwareProfile,
    ) -> Dict[str, any]:
        """
        Calculates theoretical execution latency and determines hardware bottleneck.
        """
        flops = profile["flops"]
        bytes_transferred = profile["bytes"]
        intensity = profile["arithmetic_intensity"]

        compute_latency_sec = flops / hardware.peak_flops
        memory_latency_sec = bytes_transferred / hardware.peak_bandwidth_bytes

        total_latency_sec = max(compute_latency_sec, memory_latency_sec)
        total_latency_ms = total_latency_sec * 1000.0

        is_compute_bound = intensity >= hardware.critical_intensity

        return {
            "hardware": hardware.name,
            "latency_ms": total_latency_ms,
            "intensity": intensity,
            "critical_intensity": hardware.critical_intensity,
            "regime": "COMPUTE_BOUND" if is_compute_bound else "MEMORY_BANDWIDTH_BOUND",
            "attainable_tflops": (flops / total_latency_sec) / 1e12,
        }


class SLABudgetEngine:
    """
    Calculates queueing delays and P99 latency bounds under M/M/c queueing models.
    """

    @staticmethod
    def calculate_p99_latency_mm1(
        arrival_rate_lambda: float,
        service_time_ms: float,
    ) -> Tuple[float, float, bool]:
        """
        Computes P99 end-to-end response time for an M/M/1 queue.
        Returns: (utilization_rho, p99_latency_ms, is_stable)
        """
        mu = 1000.0 / service_time_ms  # Service rate in req/s
        rho = arrival_rate_lambda / mu

        if rho >= 1.0:
            return rho, float("inf"), False

        # Analytical P99 formula: T_p99 = ln(100) / (mu * (1 - rho))
        t_p99_sec = math.log(100.0) / (mu * (1.0 - rho))
        t_p99_ms = t_p99_sec * 1000.0
        return rho, t_p99_ms, True


# =====================================================================
# Verification and Benchmark Harness
# =====================================================================

def run_hardware_roofline_test_suite() -> None:
    """Verifies Roofline calculations, regime detection, and queueing dynamics."""
    print("=" * 75)
    print("RUNNING HARDWARE-AWARE ARCHITECTURE & ROOFLINE VALIDATION SUITE")
    print("=" * 75)

    # -----------------------------------------------------------------
    # Test 1: Roofline Analysis across Small vs Large Batch Regimes
    # -----------------------------------------------------------------
    print("\n[Test 1] Profiling Linear GEMM [in=4096, out=4096] on NVIDIA H100...")
    h100 = TARGET_HARDWARE_SPECS["NVIDIA_H100"]
    print(f"  Target Accelerator: {h100.name}")
    print(f"  Peak Compute: {h100.peak_tflops:.1f} TFLOPs | Bandwidth: {h100.peak_bandwidth_gb:.1f} GB/s")
    print(f"  Critical Knee (I_crit): {h100.critical_intensity:.2f} FLOPs/Byte")

    # Small Batch (B = 1: LLM Generation Token Step)
    profile_b1 = RooflineAnalyzer.profile_linear_layer(4096, 4096, batch_size=1)
    eval_b1 = RooflineAnalyzer.evaluate_roofline_latency(profile_b1, h100)

    print(f"\n  [Batch Size = 1]")
    print(f"    Arithmetic Intensity: {eval_b1['intensity']:.2f} FLOPs/Byte")
    print(f"    Execution Regime:     {eval_b1['regime']}")
    print(f"    Attainable TFLOPs:    {eval_b1['attainable_tflops']:.2f} / {h100.peak_tflops:.1f} TFLOPs")
    print(f"    Theoretical Latency:  {eval_b1['latency_ms']:.4f} ms")
    assert eval_b1["regime"] == "MEMORY_BANDWIDTH_BOUND", "Batch 1 should be memory-bound!"

    # High Batch (B = 128: High Concurrency Serving)
    profile_b128 = RooflineAnalyzer.profile_linear_layer(4096, 4096, batch_size=128)
    eval_b128 = RooflineAnalyzer.evaluate_roofline_latency(profile_b128, h100)

    print(f"\n  [Batch Size = 128]")
    print(f"    Arithmetic Intensity: {eval_b128['intensity']:.2f} FLOPs/Byte")
    print(f"    Execution Regime:     {eval_b128['regime']}")
    print(f"    Attainable TFLOPs:    {eval_b128['attainable_tflops']:.2f} / {h100.peak_tflops:.1f} TFLOPs")
    print(f"    Theoretical Latency:  {eval_b128['latency_ms']:.4f} ms")
    assert eval_b128["regime"] == "COMPUTE_BOUND", "Batch 128 should be compute-bound!"

    print("  [PASSED] Roofline model correctly captures memory-to-compute phase transition.")

    # -----------------------------------------------------------------
    # Test 2: SLA Budget & Queueing Stability Analysis
    # -----------------------------------------------------------------
    print("\n[Test 2] Evaluating Production M/M/1 SLA Feasibility...")
    arrival_rate = 120.0     # 120 requests / sec
    service_time_fast = 5.0  # 5 ms inference -> mu = 200 req/s

    rho, p99_ms, is_stable = SLABudgetEngine.calculate_p99_latency_mm1(arrival_rate, service_time_fast)
    print(f"  Configuration: Arrival Rate = {arrival_rate:.1f} req/s | Service Time = {service_time_fast:.1f} ms")
    print(f"    System Utilization (rho): {rho:.2f}")
    print(f"    Analytical P99 Latency:   {p99_ms:.2f} ms")
    print(f"    Queue Stability:          {is_stable}")
    assert is_stable and p99_ms < 15.0, "System should be stable with P99 < 15 ms!"

    # Unstable Overload Test
    service_time_slow = 10.0  # 10 ms inference -> mu = 100 req/s (< 120 req/s arrival)
    rho_unstable, p99_unstable, is_stable_bad = SLABudgetEngine.calculate_p99_latency_mm1(arrival_rate, service_time_slow)
    print(f"\n  Overload Test: Service Time = {service_time_slow:.1f} ms (mu = 100 < lambda = 120)")
    print(f"    System Utilization (rho): {rho_unstable:.2f}")
    print(f"    Queue Stability:          {is_stable_bad} (Queue length diverges to infinity)")
    assert not is_stable_bad and math.isinf(p99_unstable), "Overloaded system must be flagged as unstable!"

    print("  [PASSED] Queueing theory SLA analysis operates strictly to mathematical specification.")

    print("\n" + "=" * 75)
    print("ALL HARDWARE-AWARE ARCHITECTURE TESTS COMPLETED SUCCESSFULLY!")
    print("=" * 75)


if __name__ == "__main__":
    run_hardware_roofline_test_suite()
```

---

## Check your understanding

- [ ] **Machine Balance Calculation:** Calculate $I_{\text{crit}} = \frac{P_{\text{peak}}}{B_{\text{peak}}}$ for the target deployment hardware before designing layer shapes.
- [ ] **Arithmetic Intensity Audit:** Ensure all high-volume layers exceed $I_{\text{crit}}$ or leverage fused Triton / TensorRT kernels to avoid DRAM latency traps.
- [ ] **Avoid Isolated Depthwise Convolutions:** In modern GPU deployments, avoid standalone depthwise convolutions ($I \approx 4.5$); prefer inverted bottleneck blocks with high expansion ratios or standard convolutions.
- [ ] **M/M/c Stability Invariant:** Verify that peak arrival rate satisfies $\rho = \frac{\lambda}{c \mu} < 0.70$ to prevent exponential queueing tail explosions.
- [ ] **Dynamic Batch Window Budgeting:** Cap dynamic batching queue timeouts such that $t_{\text{wait}} + T_{\text{inference}} \le T_{\text{SLA\_budget}}$.

---

> [!cheatsheet] Hardware-Aware Design, Roofline & SLA Budgeting — Master Cheat Sheet
> ### 1. Roofline Model Equations
> - **Arithmetic Intensity:** $I = \frac{\text{FLOPs}}{\text{Bytes Transferred (DRAM)}}$.
> - **Machine Balance (Ridge Point):** $I_{\text{crit}} = \frac{P_{\text{peak}}}{B_{\text{peak}}}$ (FLOP/Byte).
> - **Attainable Performance:** $P = \min\left(P_{\text{peak}},\, I \times B_{\text{peak}}\right)$.
>
> ### 2. Canonical Layer Intensities & Queueing
> - **Depthwise Conv:** $I \approx 4.5$ FLOP/B (severely memory-bound on modern GPUs).
> - **FlashAttention:** Avoids $O(N^2)$ HBM materialization via SRAM tiling, raising $I$ into the compute-bound regime.
> - **$M/M/1$ Mean Latency:** $W = \frac{1}{\mu - \lambda} = \frac{T_{\text{service}}}{1 - \rho}$ where $\rho = \frac{\lambda}{\mu}$; keep $\rho < 0.70$.
> - **Little's Law:** $L = \lambda \cdot W$ (average in-flight requests = arrival rate $\times$ mean latency).
>
> ### 3. Architecture & SLA Checklist
> - [ ] Compute $I_{\text{crit}}$ for the target GPU/SoC before selecting layer blocks
> - [ ] Fuse memory-bound ops or use FlashAttention to raise $I$ toward $I_{\text{crit}}$
> - [ ] Size replicas so peak traffic keeps utilization $\rho < 0.70$
> - [ ] Cap dynamic batching wait window so $t_{\text{wait}} + T_{\text{inference}} \le T_{\text{SLA}}$

### Try It Live (Browser Python)

Run this pure-Python Roofline and $M/M/1$ queueing calculator to see why Depthwise Conv is memory-bound on an H100 and how utilization $\rho$ explodes tail latency:

```python
def roofline_perf(ai_flop_per_byte, peak_tflops, bw_gb_s):
    i_crit = (peak_tflops * 1e12) / (bw_gb_s * 1e9)
    attainable_tflops = min(peak_tflops, (ai_flop_per_byte * bw_gb_s) / 1e3)
    regime = "COMPUTE-BOUND" if ai_flop_per_byte >= i_crit else "MEMORY-BOUND"
    return i_crit, attainable_tflops, regime

for name, ai in [("Depthwise Conv (AI=4.5)", 4.5), ("Dense Linear (AI=180)", 180.0), ("FlashAttention (AI=350)", 350.0)]:
    ic, att, reg = roofline_perf(ai, 989.0, 3350.0)
    print(f"{name:25s} | I_crit={ic:5.1f} | Attainable={att:6.1f} TFLOP/s | {reg}")

service_ms = 2.0
for rho in [0.30, 0.70, 0.90, 0.98]:
    mean_w = service_ms / (1.0 - rho)
    print(f"rho={rho:.2f} -> Mean Latency={mean_w:6.2f} ms ({mean_w / service_ms:.1f}x service time)")
```

---

## Interview practice

### Scenario Drills

#### Question 1: Arithmetic Intensity of FlashAttention vs Standard Attention
**Scenario:** A candidate states: *"FlashAttention-2 runs up to $3\times$ faster than standard PyTorch attention because it eliminates $50\%$ of the FLOPs."* Refute this statement mathematically using the Roofline model, and derive the exact mechanism of FlashAttention's speedup.

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
1. **The FLOP Invariant:**  
   The candidate's claim is **mathematically false**. FlashAttention does **not** reduce the number of FLOPs! In fact, FlashAttention executes slightly *more* FLOPs than naive attention because it recomputes local softmax scaling factors during backward propagation to save activation memory. Both algorithms compute the exact same mathematical dot products:
   $$W_{\text{attention}} = 4 B S^2 d \text{ FLOPs}$$

2. **The True Bottleneck: High Bandwidth Memory (HBM) Traffic:**  
   - In standard attention, the intermediate matrix $S = Q K^T \in \mathbb{R}^{B \times H \times S \times S}$ is written to GPU HBM, read back for softmax, written back to HBM, and read again for multiplication with $V$.
   - The total DRAM data transfer scales quadratically with sequence length:
     $$\text{Traffic}_{\text{Standard}} = O(B \cdot H \cdot S^2) \text{ bytes}$$
   - Arithmetic intensity is:
     $$I_{\text{Standard}} = \frac{4 B S^2 d}{O(B H S^2)} = O(d) \approx 64 \text{ to } 128 \text{ FLOPs/Byte}$$
   - On an NVIDIA H100 ($I_{\text{crit}} = 295.2$), standard attention is severely **memory-bandwidth bound**. Tensor Cores spend most of their time idle waiting for HBM round-trips.

3. **FlashAttention's Architectural Breakthrough:**  
   - FlashAttention partitions the $Q, K, V$ matrices into small tiles that fit entirely inside high-speed **on-chip SRAM** ($228\text{ KB}$ per Streaming Multiprocessor on H100).
   - Using the **Online Softmax Algorithm**, it computes softmax incrementally across blocks without ever materializing the $S \times S$ matrix in HBM.
   - DRAM traffic drops from $O(S^2)$ to $O(S \cdot d)$.
   - Arithmetic intensity increases to:
     $$I_{\text{Flash}} = O\left( \frac{\text{SRAM Tile Size}}{d} \right) \approx 300 \text{ to } 500 \text{ FLOPs/Byte}$$
   - By exceeding $I_{\text{crit}}$, FlashAttention moves attention from the memory-bound slope onto the **compute-bound plateau**, saturating Tensor Cores and achieving a $2\times$ to $4\times$ speedup without altering the mathematical output.

</details>

---

### Question 2: Memory-Bound vs Compute-Bound Invariant under INT8 Quantization
**Scenario:** You quantize a model from FP16 to INT8. For Layer 1 (a standard large GEMM), inference latency drops by exactly $50\%$. For Layer 2 (a sequence of LayerNorm and GELU operations), inference latency drops by only $3\%$. Explain this disparity using the Roofline model.

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
1. **Layer 1: Compute-Bound Large GEMM:**
   - In Layer 1, the arithmetic intensity satisfies $I \ge I_{\text{crit}}$.
   - Hardware execution time is governed by raw compute throughput:
     $$T_{\text{GEMM}} = \frac{W_{\text{FLOPs}}}{P_{\text{peak}}}$$
   - On modern Tensor Cores (e.g., Ada Lovelace or Hopper), peak INT8 compute capacity is exactly twice peak FP16 capacity:
     $$P_{\text{peak, INT8}} = 2 \times P_{\text{peak, FP16}}$$
   - Consequently, the theoretical execution time halves:
     $$T_{\text{INT8}} = \frac{W_{\text{FLOPs}}}{2 \cdot P_{\text{peak, FP16}}} = 0.5 \times T_{\text{FP16}}$$
   - The observed $50\%$ latency reduction matches the theoretical doubling of compute throughput.

2. **Layer 2: Memory-Bound LayerNorm and GELU:**
   - LayerNorm and GELU are elementwise / reduction operations with low arithmetic intensity ($I \approx 0.5$ to $1.5 \text{ FLOPs/Byte} \ll I_{\text{crit}}$).
   - Execution time is bounded entirely by memory bandwidth:
     $$T_{\text{Norm}} = \frac{Q_{\text{Bytes}}}{B_{\text{peak}}}$$
   - LayerNorm requires computing the mean $\mu$ and variance $\sigma^2$ across the hidden dimension. To prevent numerical overflow and underflow during variance summation, intermediate accumulators **must remain in FP32 or FP16 registers**.
   - Furthermore, in many runtime engines, if INT8 quantization does not support fused normalization kernels, the tensor must be cast from INT8 to FP32, normalized, and re-quantized back to INT8. The extra casting instructions and memory traffic offset any minor memory bus savings, resulting in a negligible $3\%$ speedup.

</details>

---

### Question 3: Little's Law and GPU Concurrency Dimensioning
**Scenario:** Your microservice handles an average arrival rate of $\lambda = 500$ queries per second. The neural network inference engine requires $T = 40\text{ ms}$ per batch. What is the minimum number of concurrent requests the system must process simultaneously to prevent unbounded queue growth? Formulate this using Little's Law, and explain how server worker pool sizing relates to GPU stream concurrency.

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
1. **Application of Little's Law:**  
   Little's Law is a fundamental invariant of queueing systems:
   $$L = \lambda \cdot W$$
   Where:
   - $L$ = Average number of concurrent requests in the system.
   - $\lambda$ = Arrival rate ($500 \text{ req/sec}$).
   - $W$ = Average time a request spends in the system ($40\text{ ms} = 0.040\text{ sec}$).

2. **Concurrency Calculation:**
   $$L = 500 \text{ req/sec} \times 0.040 \text{ sec} = \mathbf{20 \ concurrent \ requests}$$
   To keep pace with the arrival stream without unbounded queue growth, the server architecture must maintain at least **20 active requests in flight** at any given instant.

3. **GPU Hardware Mapping & Stream Concurrency:**
   - If the GPU executes requests strictly sequentially with batch size 1 ($B = 1$), each request takes $40\text{ ms}$. The single-worker throughput is:
     $$\mu = \frac{1}{0.040} = 25 \text{ req/sec}$$
     To serve $500 \text{ req/sec}$, the system would require $\frac{500}{25} = 20$ separate physical GPUs!
   - **Architectural Solution: Dynamic Server-Side Batching:**  
     Instead of sequential execution, configure an inference gateway (e.g., Triton Inference Server dynamic batcher) with a max queue delay window ($t_{\text{wait}} = 2\text{ ms}$) to aggregate incoming requests into batches of size $B = 20$.
     Because large GEMMs operate closer to the compute-bound roofline plateau, processing a batch of 20 takes only marginally longer than batch 1 (e.g., $48\text{ ms}$ instead of $40\text{ ms}$).  
     Throughput becomes:
     $$\mu_{\text{batched}} = \frac{20}{0.048} \approx 416 \text{ req/sec}$$
     A single physical GPU with dynamic batching serves over $80\%$ of the total traffic volume, slashing hardware procurement costs by over $\$150,000$.

</details>

---

### Question 4: P99 Latency Spikes under Heterogeneous Sequence Lengths
**Scenario:** In an online LLM serving cluster, client requests arrive with prompt lengths ranging from 10 tokens to 4,000 tokens. The P50 latency is $12\text{ ms}$, but the P99 latency is $380\text{ ms}$. Profiling reveals that short requests are frequently blocked behind a single massive request in the static batch. How does **Continuous / Iterative Batching (vLLM / Orca)** eliminate this queueing pathology?

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
1. **The Static Batching Pathology (Head-of-Line Blocking):**  
   In traditional static batching:
   - $B$ requests are grouped together into a tensor $[B, S_{\max}, D]$.
   - Shorter sequences must be padded with dummy tokens to match the longest sequence in the batch ($S_{\max}$).
   - The batch cannot release any request until **the longest request in the batch finishes generating all its tokens**.
   - A client requesting a 5-token completion that is grouped with a client generating 2,048 tokens is trapped in the GPU memory space for the entire generation time of the 2,048-token request, causing severe P99 latency degradation.

2. **The Continuous (Iterative) Batching Architecture:**  
   Pioneered by Orca (Yu et al., 2022) and popularized by vLLM:
   - Batching operates at the **iteration level** (single token generation step) rather than the request level.
   - At every single decode step $t$:
     1. Requests that emit the `<EOS>` token are evicted immediately, freeing their KV-cache memory blocks back to the memory pool.
     2. Newly arrived requests from the queue are injected into the running batch at step $t+1$ without waiting for ongoing requests to finish.
   - Padded tokens are eliminated using **PagedAttention** (virtual memory paging for KV tensors).

3. **Queueing Impact:**  
   Continuous batching decouples individual request latencies from the variance of neighboring batch elements. Short requests complete and return in $O(S_{\text{short}} \cdot T_{\text{step}})$, restoring P99 latency to within $2\times$ of P50.

</details>

---

### Quick-Fire Interview Questions

> [!interview]
> **Why can a MobileNet-style depthwise separable convolution with 8x fewer FLOPs run *slower* on an NVIDIA H100 than a standard dense convolution?**  
> An H100 has a machine balance $I_{\text{crit}} \approx 295$ FLOP/Byte in FP16. Standard dense convolutions reuse weights across many channels ($I \sim 100$–$300$), whereas depthwise convolutions perform only ~9 MACs per element ($I \approx 4.5$ FLOP/Byte), hitting the HBM bandwidth ceiling at $<2\%$ of peak Tensor Core compute.

> [!interview]
> **How does FlashAttention dramatically speed up long-context attention without changing the mathematical output or reducing FLOPs?**  
> Standard attention materializes the $O(N^2)$ $QK^T$ and softmax matrices in slow HBM, making it memory-bandwidth bound. FlashAttention tiles $Q, K, V$ into fast on-chip SRAM and uses online softmax rescaling, reducing HBM traffic from $O(N^2)$ to $O(N)$ and pushing arithmetic intensity above $I_{\text{crit}}$.

> [!interview]
> **Why do production inference clusters target $\rho \le 0.70$ utilization instead of $95\%$ when enforcing a strict P99 latency SLA?**  
> By queueing theory ($W = T_{\text{service}} / (1 - \rho)$ for $M/M/1$), latency grows hyperbolically as $\rho \to 1$. At $\rho = 0.70$, mean latency is $3.3\times$ service time; at $\rho = 0.95$, it jumps to $20\times$, and Poisson arrival bursts cause P99 latency to blow past SLA budgets.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Hardware-Aware Design & Latency Budgets Quiz](/practice/quiz/nn06-07-hardware-aware-latency-budgets/).

<details>
<summary><strong>1. How is a hardware accelerator's machine balance (ridge point) $I_{\text{crit}}$ defined?</strong></summary>

$I_{\text{crit}} = \frac{P_{\text{peak}}}{B_{\text{peak}}}$, the ratio of peak compute throughput (FLOP/s) to peak memory bandwidth (Bytes/s).
</details>

<details>
<summary><strong>2. On the Roofline plot, what bounds performance when an operator's arithmetic intensity $I < I_{\text{crit}}$?</strong></summary>

Memory bandwidth: $P_{\text{attainable}} = I \times B_{\text{peak}}$. Adding more CUDA/Tensor cores does not speed it up; only reducing DRAM traffic or increasing bandwidth helps.
</details>

<details>
<summary><strong>3. What happens to $I_{\text{crit}}$ when you quantize a model from FP16 to INT8 on a GPU where INT8 TOPS is 2x FP16 TFLOPS?</strong></summary>

Peak compute doubles ($2\times P_{\text{peak}}$) while memory bandwidth $B_{\text{peak}}$ stays fixed, so $I_{\text{crit}}$ **doubles**—while INT8 tensors also halve bytes transferred, doubling the layer's arithmetic intensity $I$.
</details>

<details>
<summary><strong>4. In $M/M/c$ queueing, what does $\rho = \frac{\lambda}{c \mu}$ represent?</strong></summary>

**Server utilization**: the ratio of request arrival rate $\lambda$ to total cluster service capacity $c \mu$. If $\rho \ge 1$, the queue grows unboundedly.
</details>

<details>
<summary><strong>5. According to Little's Law ($L = \lambda W$), if a service handles $\lambda = 2{,}000$ req/s at mean latency $W = 0.015\text{ s}$, how many requests are in flight on average?</strong></summary>

$L = 2{,}000 \times 0.015 = \mathbf{30}$ concurrent in-flight requests.
</details>

<details>
<summary><strong>6. True or False: Static batching of heterogeneous sequence lengths (e.g., 16 tokens and 2,048 tokens) in one batch forces short requests to wait for the longest sequence in the batch.</strong></summary>

True: static batching pads all sequences to the batch max length, causing severe head-of-line blocking and P99 spikes; **continuous (iteration-level) batching** resolves this.
</details>

## References

- [PyTorch Automatic Mixed Precision (	orch.amp)](https://pytorch.org/docs/stable/amp.html)
- [PyTorch DistributedDataParallel (DDP)](https://pytorch.org/docs/stable/notes/ddp.html)
- [ONNX Runtime Quantization & Performance Tuning](https://onnxruntime.ai/docs/performance/quantization.html)

## Summary

- **Roofline First:** Compare every layer's arithmetic intensity $I$ against silicon machine balance $I_{\text{crit}} = P_{\text{peak}} / B_{\text{peak}}$ before optimizing FLOPs.
- **Avoid Low-Intensity Traps:** Isolated depthwise convolutions starve modern GPUs; prefer fused inverted bottlenecks or SRAM-tiled kernels like FlashAttention.
- **Queueing Headroom ($\rho < 0.70$):** Dimension replicas with $M/M/c$ and Little's Law so traffic bursts do not trigger hyperbolic tail-latency explosions.
- **Continuous Batching & Bounded Windows:** Cap dynamic batching wait timeouts and use iteration-level scheduling to protect P99 on variable-length traffic.

---

This module is part of [Track 06: Neural Network Performance & Deployment](../README.md).
