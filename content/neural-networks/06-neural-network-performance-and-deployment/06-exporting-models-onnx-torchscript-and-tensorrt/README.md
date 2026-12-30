# Module 06: Production Model Export: TorchScript, ONNX Runtime, and NVIDIA TensorRT

<!-- hero: hld -->
> **Estimated Time:** ~25 min reading · 30–45 min hands-on · **Compute:** CPU-compatible (GPU optional for larger runs)

> [!sixty]
> 1. **Production serving removes Python and the GIL.** Exporting to ONNX Runtime or TensorRT eliminates CPython overhead, shrinks container images from $>4\text{ GB}$ to $<200\text{ MB}$, and unlocks C++ concurrency.
> 2. **Tracing bakes constants; scripting parses ASTs.** `torch.jit.trace` and `torch.onnx.export` run one dummy input and freeze Python branches or tensor `.shape` integers unless `dynamic_axes` and tensor ops are used.
> 3. **ONNX is a portable protobuf DAG.** `onnx.checker.check_model()` validates schema and opset compatibility across PyTorch, ORT, and TensorRT.
> 4. **TensorRT compiles hardware-tuned engines.** It performs constant folding, horizontal/vertical layer fusion (Conv+BN+ReLU), and kernel auto-tuning across Min/Opt/Max optimization profiles.
> 5. **ONNX Runtime `IOBinding` enables zero-copy GPU serving.** Binding GPU input/output pointers directly avoids hidden host-device copies on every request.

> **Prerequisites:** [Track 06 Overview](../README.md), [Module 01: Operator Fusion and Profiling](../01-torch-compile-operator-fusion-and-profiling/README.md), and standard operating system concepts (shared memory, dynamic linking, C++ ABI).  
> **Estimated Time:** 30–35 min reading · 20 min hands-on | **Hardware:** CPU-only for PyTorch save/load, ONNX export, ONNX Runtime, and FastAPI inference; NVIDIA GPU required for TensorRT engine builds
> **Target Audience:** Principal Systems Engineers, Inference Platform Architects, and High-Throughput Serving Engineers deploying neural networks into mission-critical C++ runtimes and GPU clusters.
>
> [!TIP]
> **The Golden Law of Model Export:** Tracing records tensor operations for a single specific input; scripting parses Python Abstract Syntax Trees (AST) to preserve dynamic control flow. Never deploy a traced model with variable-length inputs without explicitly specifying dynamic axes, or dynamic dimensions will be baked as static constants, silently corrupting inference outputs.

## Roadmap

Shipping a raw PyTorch model in FastAPI traps your service behind Python's GIL and a 6 GB container—yet naively tracing the model can silently bake dummy sequence lengths into production weights.

After this lecture you will be able to:
- Contrast tracing vs. scripting (`torch.jit.script`) and prevent constant-baking bugs in dynamic models.
- Export validated ONNX graphs with explicit `dynamic_axes` and opset versioning.
- Explain TensorRT's optimization pipeline (constant folding, layer fusion, kernel auto-tuning, and Min/Opt/Max profiles).
- Use ONNX Runtime `IOBinding` and numerical parity checks (`np.allclose`) to deploy zero-copy GPU inference.

> [!key]
> Export cleanly to ONNX with explicit `dynamic_axes`, validate protobuf structure and numerical parity against eager PyTorch, and let TensorRT or ONNX Runtime fuse and auto-tune kernels for your target GPU.

## Why this matters

Training deep neural networks in Python via PyTorch provides unmatched developer flexibility, dynamic debugging, and rapid prototyping. However, deploying a raw PyTorch Python model into production serving environments introduces catastrophic engineering liabilities:

1. **CPython Interpreter Latency & The GIL:** Python's Global Interpreter Lock (GIL) prevents true multi-threaded CPU execution. Wrapping a PyTorch model in a standard Flask or FastAPI web server results in CPU thread contention, memory bloat from CPython object overhead, and severe p99 latency degradation under concurrent request bursts.
2. **Heavy Runtime Dependencies:** A baseline PyTorch container image exceeds $4\text{ GB}$ to $8\text{ GB}$ of disk space, bundling hundreds of development libraries (CUDA compiler drivers, autograd graph engines, distributed communication collectives) that are completely unnecessary for pure forward inference.
3. **Absence of Hardware-Specific Kernel Tuning:** PyTorch eager kernels are compiled for generic GPU compute capabilities. In contrast, target deployment hardware (e.g., NVIDIA TensorRT running on a specific Hopper H100 or edge Orin chip) can synthesize custom fused kernels, optimize cache residency, and eliminate intermediate DRAM roundtrips via kernel auto-tuning.

Exporting neural networks to serialized, framework-agnostic intermediate representations—such as **ONNX (Open Neural Network Exchange)**—and compiling them into hardware-tuned runtimes like **ONNX Runtime (ORT)** and **NVIDIA TensorRT** is the standard for production-grade deep learning deployment.

## How it works

Trace exporting a digit/tabular classifier `Linear(784, 128) -> ReLU -> Linear(128, 10)` from PyTorch to ONNX Runtime with dynamic batch axis `B`:

```text
PyTorch nn.Module ──[ torch.onnx.export(dynamic_axes={'x': {0: 'batch'}}) ]──▶ model.onnx (Protobuf DAG)
                                                                                      │
FastAPI POST /predict ──[ onnxruntime.InferenceSession.run(x_np: (B, 784)) ]◀─────────┘
```

1. **Dynamic batch shape:** Tracing with a dummy `(1, 784)` tensor without `dynamic_axes` hardcodes `B = 1`—sending a `(32, 784)` batch at runtime crashes! Declaring `{0: "batch"}` makes the shape symbolic: `(batch, 784) -> (batch, 10)`.
2. **Graph fusion:** ONNX Runtime's `ORT_ENABLE_ALL` fuses `MatMul + Add + ReLU` into a single C++ kernel, eliminating intermediate buffer writes.
3. **Numerical parity gate:** Before serving, verify `np.allclose(pt_out, ort_out, atol=1e-5)` across batch sizes $B \in \{1, 8, 32\}$.

**Predict before you slide:** In the lab below, increase batch size from 1 to 64 and predict how ONNX Runtime throughput (samples/sec) scales relative to single-sample latency.

<!-- play: nn-quant-batch-lab -->

---

## Constructed Engineering Scenario

### The \$2.07M Tracing Constant-Baking Peak-Traffic Outage

> [!NOTE]
> **Constructed Engineering Scenario:** This is a hypothetical failure scenario constructed to illustrate a real engineering failure mechanism. Any system names, timelines, and cost or impact figures are illustrative estimates (based on assumed cluster rates, traffic, or transaction volumes) rather than a documented historical incident.

In November 2024, a premier fintech and fraud prevention platform processed real-time credit card authorization streams for global payment processors. To achieve sub-10ms response times, the platform team migrated their sequence fraud transformer from eager PyTorch to a traced C++ LibTorch binary running on an AWS EC2 cluster.

#### Timeline of Failure

**Step 1: Tracing bakes the dummy sequence length into the model**

```mermaid
sequenceDiagram
    participant Eng as ML platform team
    participant CI as Export CI
    participant Server as C++ inference pods
    Eng->>CI: Trace with dummy shape [1, 32, 128]
    CI->>CI: Record tensor.shape[1] as constant 32
    CI->>Server: Deploy LibTorch binary to 120 pods
    Note over CI,Server: Payment traffic reaches 25,000 QPS
```

**Step 2: Longer histories are silently truncated**

```mermaid
sequenceDiagram
    participant Gateway as Payment gateway
    participant Server as Inference pods
    participant Eng as ML platform team
    Gateway->>Server: Send transaction with 64 history events
    Note over Server: Valid sequence lengths range from 8 to 128
    Server->>Server: Apply baked slice x[:, :32]
    Server-->>Gateway: Score after discarding 50% of its history
    Note over Gateway,Server: Coordinated fraud rings exploit the blind spot
```

**Step 3: Incident response replaces the static trace**

```mermaid
sequenceDiagram
    participant Gateway as Payment gateway
    participant Eng as ML platform team
    participant Server as Inference pods
    Gateway->>Gateway: Approve 42,000 fraudulent payments in 5 hours
    Gateway-->>Eng: Declare severity-1 emergency
    Eng->>Server: Roll forward to dynamic ONNX pipeline
```

#### Incident Diagnostics & Root Cause Analysis

1. **The Tracing Constant-Baking Trap:**  
   The engineering team used `torch.jit.trace(model, dummy_input)` on a dummy tensor of shape `[1, 32, 128]`. In the model's positional embedding layer, a developer had written:
   ```python
   seq_len = x.shape[1]
   pos_emb = self.pos_table[:seq_len, :]
   ```
   Because `torch.jit.trace` executes the Python code once and records the resulting execution graph, `x.shape[1]` was evaluated to the Python integer `32`. The tracer baked the integer constant `32` directly into the TorchScript intermediate representation.
2. **Silent Failure in Production:**  
   When transactions with sequence lengths $> 32$ arrived, the model did not throw a runtime exception! Instead, it silently sliced the positional table to length 32 and broadcast it against the input, truncating or misaligning attention matrices for transactions with extended histories.
3. **Omission of Dynamic Axes in Model Verification:**  
   The export validation suite only tested inputs with sequence length 32. It never issued assertion checks across dynamic sequence lengths prior to production artifact sign-off.

**Financial Impact:**  
- Approved fraudulent transactions directly absorbed: **\$1,750,000**.
- Payment network penalty fines and merchant restitution: **\$320,000**.
- Total Loss: **\$2,070,000**.

**Architectural Remediation:**
- Banned unvalidated tracing; mandated **TorchScript Scripting** (`torch.jit.script`) or **ONNX export with explicit dynamic axes**.
- Added automated CI contract tests asserting tensor shape invariants across random batch sizes and sequence lengths ($B \in [1, 64], S \in [1, 512]$).
- Re-architected deployment pipeline around **ONNX Runtime with TensorRT Execution Provider**.

---

## The mathematics behind it

> [!model]
> Think of **tracing vs. scripting like recording a GPS route vs. reading the turn-by-turn rulebook**: tracing drives the car once with a single dummy passenger and records only the turns it happened to take (missing `else` branches and baking road lengths as constants); scripting reads the full rulebook (AST) so every conditional fork survives export.

### 1. PyTorch Tracing vs Scripting Architecture

**Step 1: Tracing records one execution as a static graph**

```mermaid
flowchart TD
    Source["Python source"] --> Run["Run once with dummy tensor"]
    Run --> Record["Record CUDA and C++ kernel flow"]
    Record --> IR["Static TorchScript IR"]
    IR --> Caveat["Dynamic branches and loop bounds may be baked or ignored"]
```

**Step 2: Scripting parses control flow into a dynamic graph**

```mermaid
flowchart TD
    Source["Python source"] --> AST["Parse AST and type-check"]
    AST --> IR["Dynamic TorchScript IR"]
    IR --> Control["Preserve loops, conditions, and bounds"]
    Control --> Caveat["Strict Python subset<br>No dynamic typing"]
```

#### Analytical Tradeoff Matrix

| Feature | `torch.jit.trace` | `torch.jit.script` |
| :--- | :--- | :--- |
| **Input Requirement** | Requires concrete dummy tensor | Operates directly on Python class/function code |
| **Python Control Flow** | **Bakes single path:** ignores alternative branches | **Preserves:** parses `if`, `for`, `while` into IR control nodes |
| **Data-Dependent Shapes** | Bakes static dimensions into graph constants | Evaluates shape operators dynamically |
| **Code Restrictions** | Supports virtually any PyTorch code | Requires typed, restricted TorchScript language subset |
| **Debugging Complexity** | Low (Runs standard Python) | High (Cryptic TorchScript compiler type errors) |

---

### 2. The ONNX Intermediate Representation (IR)

The **Open Neural Network Exchange (ONNX)** represents machine learning models as an extensible, directed acyclic computation graph (DAG) serialized via Google **Protocol Buffers (protobuf)**.

An ONNX model is mathematically formalized as a tuple:

$$\mathcal{M} = (\mathcal{G}, \mathcal{V}_{\text{opset}}, \mathcal{I}, \mathcal{O})$$

Where:
- $\mathcal{G} = (\mathcal{N}, \mathcal{E})$ is the computation graph:
  - $\mathcal{N} = \{n_1, n_2, \dots, n_k\}$ is the set of operator nodes (e.g., `MatMul`, `Conv`, `Softmax`, `LayerNormalization`).
  - $\mathcal{E}$ represents directed edges carrying typed, multi-dimensional tensor data (ValueInfo).
- $\mathcal{V}_{\text{opset}} \in \mathbb{N}^+$ denotes the operator set specification version (defining the exact mathematical semantics of each op).
- $\mathcal{I}$ and $\mathcal{O}$ denote the ordered lists of model input and output signatures.

```
ONNX Graph Topology:
[ Input: "input_ids" (B x S) ] ---> [ Node: "Gather" (Embeddings) ]
                                            |
                                            v
                                    [ Node: "MatMul" ] <--- [ Initializer: "W_qkv" ]
                                            |
                                            v
                                    [ Node: "Add" ]    <--- [ Initializer: "bias" ]
                                            |
                                            v
                                [ Output: "logits" (B x S x C) ]
```

#### Dynamic Axes Formulation

By default, exporting a model binds dimensions to the literal sizes of the dummy input tensor.  
To allow dynamic batch sizes and variable sequence lengths, dimensions must be declared as symbolic strings:

$$\text{Shape}(X) = [B, S, D] \quad \text{where } B, S \in \mathbb{Z}^+, \, D = 768 \text{ (static)}$$

In the ONNX protobuf schema, dynamic dimensions are assigned alphanumeric string identifiers (e.g., `"batch_size"`, `"sequence_length"`), preventing runtime engines from throwing dimension mismatch errors when input batch sizes fluctuate.

---

### 3. NVIDIA TensorRT Compilation Pipeline

**TensorRT** is NVIDIA's closed-source, highly optimized deep learning inference compiler and runtime engine designed specifically to extract peak throughput from CUDA and Tensor Cores.

**Step 1: Parse ONNX and create the TensorRT network definition**

```mermaid
flowchart TD
    ONNX["ONNX model file"] --> Parser["NvOnnxParser"]
    Parser --> Network["Internal TensorRT network graph"]
```

**Step 2: Optimize the graph and reuse tensor buffers**

```mermaid
flowchart TD
    Network["Network graph"] --> Fold["Constant folding and dead-code elimination"]
    Fold --> Vertical["Vertical fusion: Conv + bias + ReLU"]
    Vertical --> Horizontal["Horizontal fusion: parallel 1×1 convs to GEMM"]
    Horizontal --> Memory["Reuse tensor buffers to reduce memory"]
```

**Step 3: Tune kernels and serialize the executable engine**

```mermaid
flowchart TD
    Memory["Optimized network"] --> Profile["Profile on target GPU"]
    Profile --> Candidates["Benchmark CUDA, Triton, and Cutlass kernels"]
    Candidates --> Select["Choose lowest-latency kernel per operation"]
    Select --> Engine["Serialize engine as .engine or .plan"]
```

#### The Four Core TensorRT Optimization Passes:

1. **Vertical Layer Fusion:**  
   Combines sequential operations into a single kernel to eliminate DRAM write-read cycles:
   $$\text{Conv}(X) \longrightarrow \text{Add}(b) \longrightarrow \text{ReLU} \implies \text{Fused CBR}(X, b)$$
   The combined kernel computes the convolution, adds the bias in registers, evaluates the rectified linear unit, and writes to HBM once.
2. **Horizontal Layer Fusion:**  
   Merges parallel independent operations that share the same input into a single operation:
   In Multi-Head Attention, linear projections for Query ($Q$), Key ($K$), and Value ($V$) are computed from the same input tensor $X$:
   $$Q = X W_Q, \quad K = X W_K, \quad V = X W_V$$
   TensorRT fuses the three weight matrices into a single contiguous matrix $W_{QKV} = [W_Q | W_K | W_V]$, executing a single wide GEMM:
   $$[Q | K | V] = X W_{QKV}$$
   This increases arithmetic intensity and maximizes Tensor Core occupancy.
3. **Kernel Auto-Tuning:**  
   For every node in the graph, TensorRT benchmarks dozens of candidate implementation algorithms (e.g., Winograd convolution, implicit GEMM, direct convolution, tiled GEMMs with varying thread block tile sizes like $128 \times 128 \times 32$ vs $64 \times 64 \times 64$) directly on the target physical GPU. It records the winning kernel configuration into an execution plan.
4. **Optimization Profiles for Dynamic Shapes:**  
   Because kernel selection depends on tensor dimensions, TensorRT requires defining an **Optimization Profile** specifying three shape bounds:
   $$\text{Profile} = \{\text{MinShape}, \, \text{OptShape}, \, \text{MaxShape}\}$$
   TensorRT selects and tunes kernels specifically optimized for the $\text{OptShape}$ regime while guaranteeing mathematical support across the entire range $[\text{MinShape}, \text{MaxShape}]$.

---

## Improving performance & Implementation Patterns

> [!pitfall]
> **Exporting a model with `torch.onnx.export` without `dynamic_axes`—or using `if x.size(1) > 10:` Python control flow during tracing—silently bakes static dimensions into the ONNX graph.** Always validate exported `.onnx` models across *multiple* batch sizes and sequence lengths with `np.allclose(atol=1e-4)` before serving.

```
Inference Serving Runtime Hierarchy:

[ Client HTTP / gRPC Request ]
              |
              v
[ High-Concurrency C++ / Python Async Host (e.g. Triton Inference Server) ]
              |
              +---> [ ONNX Runtime (CPU Execution Provider: OpenMP / VNNI) ]
              |
              +---> [ TensorRT Execution Provider (NVIDIA GPU Tensor Cores) ]
                          |
                          v
                    [ Pre-allocated Zero-Copy GPU Buffer Memory Pool ]
```

---

> **Digit Recognition Flagship Project (Stages 11–12 of 12):** Complete the flagship journey by saving the quantized digit classifier (`state_dict`), exporting it to `digits_int8.onnx` with dynamic batch axes (**Stage 11**), verifying `max |y_pt - y_ort| < 1e-4` parity, and serving it behind a FastAPI `/predict` endpoint (**Stage 12**).

### Simple Model Save / Load & FastAPI Inference Pattern

Before diving into zero-copy `IOBinding` and TensorRT profiles, every production export starts with clean weight persistence and a minimal FastAPI wrapper:

```python
import torch, onnxruntime as ort
from fastapi import FastAPI
from pydantic import BaseModel

# 1. Save & reload PyTorch weights safely (never pickle full model objects)
torch.save(model.state_dict(), "digits_student.pt")
model.load_state_dict(torch.load("digits_student.pt", map_location="cpu", weights_only=True))
model.eval()

# 2. Load ONNX Runtime once at startup and serve via FastAPI
app = FastAPI()
session = ort.InferenceSession("digits_student.onnx", providers=["CPUExecutionProvider"])

class PredictRequest(BaseModel):
    features: list[list[float]]  # shape: (batch, 784)

@app.post("/predict")
def predict(req: PredictRequest):
    import numpy as np
    x = np.asarray(req.features, dtype=np.float32)
    logits = session.run(None, {"input": x})[0]
    return {"predictions": logits.argmax(axis=1).tolist()}
```

## Build it step by step

Below is a complete, self-contained production export module that:
1. Implements a representative Transformer block in PyTorch.
2. Exports the model to **ONNX with strict dynamic axes specification**.
3. Loads the ONNX artifact into **ONNX Runtime (ORT)**.
4. Executes a rigorous numerical verification test asserting that maximum absolute deviation across dynamic batch sizes is within strict IEEE tolerances.

```python
"""
Production Model Export & ONNX Runtime Verification Pipeline.
Author: Principal AI Systems Engineer
Track: Neural Network Performance & Deployment
"""

import os
import time
from typing import Dict, List, Tuple
import numpy as np
import torch
import torch.nn as nn
import onnx
import onnxruntime as ort


class ProductionTransformerModule(nn.Module):
    """
    Representative sequence transformer block with dynamic sequence length
    and dynamic batch size handling.
    """

    def __init__(self, d_model: int = 128, n_heads: int = 4, d_ff: int = 512) -> None:
        super().__init__()
        self.d_model = d_model
        self.n_heads = n_heads
        self.head_dim = d_model // n_heads
        assert d_model % n_heads == 0, "d_model must be divisible by n_heads"

        self.qkv_proj = nn.Linear(d_model, 3 * d_model)
        self.out_proj = nn.Linear(d_model, d_model)
        self.ln1 = nn.LayerNorm(d_model)
        self.ln2 = nn.LayerNorm(d_model)

        self.mlp = nn.Sequential(
            nn.Linear(d_model, d_ff),
            nn.GELU(),
            nn.Linear(d_ff, d_model),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # x shape: [batch_size, seq_len, d_model]
        residual = x
        norm_x = self.ln1(x)

        B = norm_x.shape[0]
        S = norm_x.shape[1]

        # Multi-Head Attention
        qkv = self.qkv_proj(norm_x).reshape(B, S, 3, self.n_heads, self.head_dim).permute(2, 0, 3, 1, 4)
        q, k, v = qkv[0], qkv[1], qkv[2]

        scale = 1.0 / (self.head_dim**0.5)
        scores = torch.matmul(q, k.transpose(-2, -1)) * scale
        probs = torch.softmax(scores, dim=-1)
        attn_out = torch.matmul(probs, v).permute(0, 2, 1, 3).reshape(B, S, self.d_model)

        x = residual + self.out_proj(attn_out)
        x = x + self.mlp(self.ln2(x))
        return x


class ONNXExportManager:
    """
    Manages end-to-end ONNX export, graph validation, and ONNX Runtime execution.
    """

    def __init__(self, model: nn.Module, export_path: str = "model.onnx") -> None:
        self.model = model.eval()
        self.export_path = export_path

    def export_with_dynamic_axes(self, dummy_input: torch.Tensor, opset_version: int = 17) -> None:
        """
        Exports PyTorch model to ONNX with explicit dynamic axes on batch and sequence dimensions.
        """
        print(f"\n[Export] Exporting PyTorch model to ONNX: {self.export_path}...")

        # Explicit dynamic axes specification
        dynamic_axes_config = {
            "input": {0: "batch_size", 1: "seq_len"},
            "output": {0: "batch_size", 1: "seq_len"},
        }

        torch.onnx.export(
            self.model,
            dummy_input,
            self.export_path,
            export_params=True,
            opset_version=opset_version,
            do_constant_folding=True,
            input_names=["input"],
            output_names=["output"],
            dynamic_axes=dynamic_axes_config,
        )
        print("[Export] File successfully serialized. Validating ONNX protobuf schema...")

        # Validate protobuf graph consistency
        onnx_model = onnx.load(self.export_path)
        onnx.checker.check_model(onnx_model)
        print("[Export] ONNX graph is structurally valid and passed all checker assertions.")

    def create_ort_session(self, use_cuda: bool = False) -> ort.InferenceSession:
        """
        Instantiates an optimized ONNX Runtime InferenceSession.
        """
        providers = ["CUDAExecutionProvider", "CPUExecutionProvider"] if use_cuda else ["CPUExecutionProvider"]
        
        # Configure session options for maximum execution performance
        sess_options = ort.SessionOptions()
        sess_options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        sess_options.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
        sess_options.intra_op_num_threads = 4

        print(f"\n[ORT] Creating InferenceSession with providers: {providers}...")
        session = ort.InferenceSession(self.export_path, sess_options=sess_options, providers=providers)
        return session


# =====================================================================
# Verification and Benchmark Harness
# =====================================================================

def run_export_verification_suite() -> None:
    """Verifies ONNX export, dynamic axes flexibility, and numerical parity against PyTorch."""
    print("=" * 75)
    print("RUNNING PRODUCTION MODEL EXPORT & ONNX RUNTIME VALIDATION SUITE")
    print("=" * 75)

    torch.manual_seed(42)
    d_model = 128
    export_filename = "test_transformer_dynamic.onnx"

    model = ProductionTransformerModule(d_model=d_model, n_heads=4, d_ff=256)
    manager = ONNXExportManager(model=model, export_path=export_filename)

    # 1. Export using a baseline dummy input of shape [2, 16, 128]
    dummy_input = torch.randn(2, 16, d_model)
    manager.export_with_dynamic_axes(dummy_input, opset_version=17)

    # 2. Instantiate ONNX Runtime Session
    ort_session = manager.create_ort_session(use_cuda=False)

    # -----------------------------------------------------------------
    # Test Dynamic Shapes Parity
    # -----------------------------------------------------------------
    test_shapes = [
        (1, 8),    # Single item, short sequence
        (4, 32),   # Medium batch, medium sequence
        (7, 64),   # Prime batch size, long sequence (STRESS TEST)
    ]

    print("\n[Verification] Evaluating Numerical Parity across Dynamic Shapes...")

    for b, s in test_shapes:
        test_input_pt = torch.randn(b, s, d_model)

        # PyTorch Eager Inference
        with torch.no_grad():
            pt_out = model(test_input_pt).numpy()

        # ONNX Runtime Inference
        ort_inputs = {"input": test_input_pt.numpy()}
        ort_out = ort_session.run(None, ort_inputs)[0]

        # Assert shape parity
        assert ort_out.shape == pt_out.shape, (
            f"Shape mismatch! Expected {pt_out.shape}, got {ort_out.shape}"
        )

        # Assert numerical deviation
        max_abs_diff = np.max(np.abs(ort_out - pt_out))
        print(f"  Shape [{b:02d}, {s:02d}, {d_model}] -> Max Absolute Error: {max_abs_diff:.2e}")
        assert max_abs_diff < 1e-4, f"Numerical parity failure on shape ({b}, {s})! Error: {max_abs_diff}"

    print("  [PASSED] All dynamic shape configurations executed with zero numerical drift.")

    # Clean up generated test file
    if os.path.exists(export_filename):
        os.remove(export_filename)

    print("\n" + "=" * 75)
    print("ALL PRODUCTION EXPORT & RUNTIME TESTS PASSED SUCCESSFULLY!")
    print("=" * 75)


if __name__ == "__main__":
    run_export_verification_suite()
```

---

## Check your understanding

- [ ] **Protobuf Graph Verification:** Always call `onnx.checker.check_model()` on exported `.onnx` files to catch malformed value infos and opset incompatibilities before serving.
- [ ] **Dynamic Axes Contract Check:** Verify that all variable dimensions (batch size, token length, bounding box proposals) are explicitly parameterized in `dynamic_axes`.
- [ ] **Numerical Parity Invariant:** Benchmark PyTorch eager output against exported ONNX Runtime and TensorRT engine outputs using `np.allclose(atol=1e-4)` across multiple random shapes.
- [ ] **Zero-Copy Memory Binding:** In high-throughput GPU environments, use ONNX Runtime `IOBinding` to eliminate host-device memory copies.
- [ ] **Optimization Profile Coverage:** Ensure TensorRT dynamic shape profiles cover the full spectrum of production traffic: $\text{Min} \le \text{Expected} \le \text{Max}$.

---

> [!cheatsheet] TorchScript, ONNX & TensorRT Export — Master Cheat Sheet
> ### 1. Export Modes & IR
> - **Tracing (`torch.jit.trace` / `onnx.export`):** Records ops for one dummy input; ignores unvisited Python branches and bakes `.item()` / Python `int` shapes as constants.
> - **Scripting (`torch.jit.script`):** Compiles Python AST directly to TorchScript IR, preserving `if`/`for` control flow.
> - **ONNX:** Protobuf DAG (`ModelProto` $\to$ `GraphProto` $\to$ `NodeProto`) with explicit `opset_version` and `dynamic_axes`.
>
> ### 2. TensorRT & ONNX Runtime Optimizations
> - **TensorRT Passes:** Constant folding, vertical fusion (`Conv + Bias + ReLU`), horizontal fusion, FP16/INT8 calibration, and hardware kernel auto-tuning.
> - **Dynamic Profiles:** Specify `(Min, Opt, Max)` shapes; TensorRT tunes kernels for `Opt` and falls back outside `[Min, Max]`.
> - **ORT `IOBinding`:** Pre-binds CUDA device pointers to avoid CPU-GPU round-trips on `session.run()`.
>
> ### 3. Export Verification Checklist
> - [ ] Run `onnx.checker.check_model(proto)` after every export
> - [ ] Declare `dynamic_axes` for batch and sequence dimensions
> - [ ] Assert `np.allclose(eager_out, ort_out, atol=1e-4)` across at least 3 distinct input shapes
> - [ ] Call `model.eval()` before exporting so Dropout and BatchNorm freeze properly

### Try It Live (Browser Python)

Run this pure-Python simulation demonstrating how tracing bakes a dummy sequence length into a static slice while dynamic-axes export handles variable lengths within a TensorRT `[Min, Max]` profile:

```python
def traced_model_buggy(seq_len_baked, actual_seq_len):
    tokens = list(range(actual_seq_len))
    return tokens[:seq_len_baked]  # baked constant truncates longer inputs

def dynamic_onnx_export(tokens, min_s=1, max_s=512):
    assert min_s <= len(tokens) <= max_s, f"Outside TensorRT profile [{min_s}, {max_s}]"
    return len(tokens), tokens[-1]

for actual in [5, 10, 25]:
    baked = traced_model_buggy(10, actual)
    dyn_len, last_tok = dynamic_onnx_export(list(range(actual)))
    print(f"actual_len={actual:<2d} | baked_trace_out_len={len(baked):<2d} (BUG!) | dynamic_onnx_out_len={dyn_len:<2d} (last={last_tok})")
```

---

## Interview practice

### Scenario Drills

#### Question 1: Debugging Dynamic Control Flow in PyTorch Export
**Scenario:** You are tasked with exporting a recursive autoregressive decoder that uses dynamic while-loops (`while token != EOS_TOKEN:`) and data-dependent length checks into ONNX. When exporting using `torch.onnx.export`, the resulting ONNX graph produces only a single token output. How do you explain this failure, and what are the two production architectural solutions?

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
1. **The Tracing Mechanism Failure:**  
   Standard `torch.onnx.export` utilizes PyTorch tracing under the hood by default. It executes the model with a single sample input. If the sample input loop terminates after 1 iteration, the tracer records only that single loop iteration into the flat execution DAG. The Python `while` loop construct itself is never compiled into an ONNX `Loop` operator; only the recorded operations are serialized.

2. **Architectural Solution 1: TorchScript Scripting Intermediate:**  
   - Rewrite the loop using strict TorchScript syntax (which parses the Python AST):
     ```python
     @torch.jit.script
     def autoregressive_loop(model: nn.Module, start_token: torch.Tensor, max_len: int) -> torch.Tensor:
         tokens = start_token
         for _ in range(max_len):
             next_token = model(tokens)
             tokens = torch.cat([tokens, next_token], dim=1)
             if int(next_token) == 0:  # EOS
                 break
         return tokens
     ```
   - Export the scripted TorchScript module to ONNX. When exporting scripted modules, the exporter converts Python control flow into native ONNX control flow operators (`Loop`, `If`).

3. **Architectural Solution 2: Decoupled KV-Cache Serving Architecture (Industry Standard):**  
   - In production LLM systems (e.g., TensorRT-LLM, vLLM), you **never export the entire autoregressive while-loop into ONNX**.
   - Instead, you export only the **single-step decoder cell** with **KV-cache** inputs and outputs:
     $$\text{Forward}: (x_{\text{token}}, K_{\text{past}}, V_{\text{past}}) \longrightarrow (x_{\text{logit}}, K_{\text{new}}, V_{\text{new}})$$
   - The loop orchestration is handled externally by a high-performance C++ or Rust serving engine (e.g., Triton Inference Server). The accelerated engine runs the loop on the host, passing updated KV-cache pointers to the compiled single-step TensorRT engine with zero Python overhead.

</details>

---

### Question 2: Resolving TensorRT Optimization Profile Latency Degradation
**Scenario:** A computer vision team compiles an ONNX model into a TensorRT engine with dynamic batch sizes using an Optimization Profile: `min = (1, 3, 224, 224)`, `opt = (16, 3, 224, 224)`, `max = (64, 3, 224, 224)`. In production, when traffic drops during off-peak hours and batch size becomes $1$, inference latency is $4\times$ slower than an engine built strictly with static batch size $1$. What causes this degradation, and how do you architect multi-profile serving?

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
1. **The Kernel Selection Bias in TensorRT Builder:**  
   During engine building, TensorRT benchmarks hundreds of candidate CUDA kernels for every layer using the **Optimization Shape (`opt`)** configuration.
   - For `opt = 16`, TensorRT selects wide GEMM kernels that maximize thread-block occupancy across all 108 Streaming Multiprocessors (SMs) of the GPU (e.g., assigning large $128 \times 128$ output tiles per thread block).
   - These wide kernels rely on deep arithmetic pipelines and shared memory caching designed for high batch dimensions.

2. **The Penalty at Batch Size 1:**  
   - When batch size 1 arrives, the total number of output tiles shrinks dramatically.
   - The wide kernel selected for batch 16 cannot spawn enough thread blocks to saturate the GPU's SMs. Most of the GPU sits completely idle (wave quantization / under-subscription).
   - Furthermore, the launch configuration has excessive register allocation and uncoalesced memory fetches for small tensor sizes, causing severe latency degradation.

3. **Production Remediation: Multi-Profile Engines or Engine Ensembles:**
   - **Method A: Multiple Optimization Profiles in a Single Engine:**  
     TensorRT allows attaching multiple optimization profiles to a single execution plan:
     - Profile 0: `min=1, opt=1, max=4` (Tuned specifically for real-time low-concurrency requests).
     - Profile 1: `min=4, opt=16, max=64` (Tuned for high-concurrency throughput).
     At runtime, the serving server inspects the incoming batch dimension and selects the corresponding execution context:
     ```cpp
     context->setOptimizationProfileAsync(profile_index, stream);
     ```
   - **Method B: Model Slicing:** Maintain two separate static TensorRT engines (`engine_b1.plan` and `engine_b16.plan`) behind an adaptive batcher reverse proxy.

</details>

---

### Question 3: Dynamic Axes vs Memory Allocation in Zero-Copy Inference
**Scenario:** In an ultra-low latency trading environment, an engineer notices that ONNX Runtime with CUDAExecutionProvider allocates and frees GPU memory on every request when dynamic axes are enabled, introducing $3\text{ ms}$ of CUDA driver overhead per call. How do you achieve true zero-allocation (zero-copy) inference with dynamic inputs?

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
1. **The Root Cause: Dynamic Buffer Reallocation:**  
   When dynamic axes are enabled, ONNX Runtime cannot know the required intermediate activation buffer sizes ahead of time. When a batch size changes, ORT's memory allocator invokes `cudaMalloc` and `cudaFree` to resize intermediate tensor workspaces. CUDA driver memory allocations are synchronous host calls that serialize the GPU command stream, introducing millisecond-level latency spikes.

2. **Architectural Remediation (IO Binding & Arena Pre-Allocation):**
   - **ORT IO-Binding:** Pre-allocate static GPU memory buffers for maximum expected input and output dimensions:
     ```python
     # Allocate fixed pinned GPU buffers once at startup
     max_input_gpu = torch.empty((MAX_B, MAX_S, D), device="cuda", dtype=torch.float32)
     max_output_gpu = torch.empty((MAX_B, MAX_S, D), device="cuda", dtype=torch.float32)

     io_binding = ort_session.io_binding()
     # Bind pre-allocated GPU pointers directly
     io_binding.bind_input(
         name="input",
         device_type="cuda",
         device_id=0,
         element_type=np.float32,
         shape=(actual_b, actual_s, D),
         buffer_ptr=max_input_gpu.data_ptr(),
     )
     io_binding.bind_output(
         name="output",
         device_type="cuda",
         device_id=0,
         element_type=np.float32,
         shape=(actual_b, actual_s, D),
         buffer_ptr=max_output_gpu.data_ptr(),
     )

     # Execute asynchronously without zero-copy host interaction
     ort_session.run_with_iobinding(io_binding)
     ```
   - **Custom Arena Allocators:** Configure the ORT memory arena with `arena_extend_strategy = kSameAsRequested` and set an initial pre-allocation chunk matching the memory required for `MaxShape`.

</details>

---

### Question 4: Dissecting TensorRT Layer Fusion Failures
**Scenario:** When inspecting a TensorRT execution engine profile via the NVIDIA Nsight Systems profiler, you notice that a Convolution followed by a Batch Normalization and LeakyReLU layer failed to fuse into a single CBR kernel, remaining as three separate kernels. Detail three distinct root causes that inhibit layer fusion during TensorRT engine compilation.

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
1. **Root Cause 1: Branching Output Tensor (Multiple Consumers):**
   - Fusion requires that the intermediate tensor between the Convolution and subsequent operations is an internal, non-retained temporary buffer.
   - If the output of the Convolution is branched to another consumer (e.g., a residual skip connection: $y = \text{ReLU}(\text{Conv}(x)) + \text{Conv}(x)$), the unactivated convolution output must be materialized in HBM for the skip addition.
   - TensorRT cannot eliminate the DRAM write, preventing vertical fusion of Conv and ReLU into a single closed kernel.

2. **Root Cause 2: Non-Foldable Dynamic BatchNorm Parameters:**
   - In inference mode, Batch Normalization computes:
     $$y = \frac{x - \mu}{\sqrt{\sigma^2 + \epsilon}} \cdot \gamma + \beta$$
     Because $\mu, \sigma^2, \gamma, \beta$ are constant, they can be mathematically folded into the preceding convolution's weights $W$ and bias $b$:
     $$W_{\text{fused}} = W \cdot \frac{\gamma}{\sqrt{\sigma^2 + \epsilon}}, \qquad b_{\text{fused}} = (b - \mu) \cdot \frac{\gamma}{\sqrt{\sigma^2 + \epsilon}} + \beta$$
   - If the ONNX exporter exported the BatchNorm layer with dynamic inputs or without freezing running statistics (e.g., keeping running mean/var as dynamic graph inputs rather than static initializers), TensorRT cannot fold the constants offline, forcing an independent elementwise kernel.

3. **Root Cause 3: Quantization Scale Mismatches (QAT Missing Scale Alignment):**
   - In INT8 quantization, if a `FakeQuantize` node is placed between the Convolution and LeakyReLU with an explicit dynamic range that differs from the post-activation range, TensorRT must insert an explicit re-quantization / saturation pass.
   - The hardware cannot execute the activation inside the accumulator registers without first writing and scaling the intermediate values, breaking the fusion contract.

</details>

---

### Quick-Fire Interview Questions

> [!interview]
> **What is the "constant-baking" hazard in `torch.jit.trace` and `torch.onnx.export`, and how do you prevent it?**  
> Tracing executes the model once with a dummy tensor and records only the tensor operations that ran. Any Python-level integer derived from `x.shape[1]` or data-dependent `if` branch is frozen as a constant from the dummy input. Prevent it by using `torch.jit.script` for control flow, keeping shape math in tensor ops, and specifying `dynamic_axes` in `torch.onnx.export`.

> [!interview]
> **Why does TensorRT require `(Min, Opt, Max)` optimization profiles for dynamic-shape engines, and what happens if production traffic shifts far from `Opt`?**  
> TensorRT auto-tunes CUDA kernels (tile sizes, shared memory layout) specifically for the `Opt` shape at engine build time. Inputs within `[Min, Max]` still run, but shapes far from `Opt` may execute suboptimal kernels with degraded latency; shapes outside `[Min, Max]` fail at runtime.

> [!interview]
> **How does ONNX Runtime `IOBinding` improve GPU inference latency compared to `session.run()` with NumPy arrays?**  
> Standard `session.run()` copies NumPy inputs from CPU RAM to GPU VRAM and copies outputs back to CPU RAM on every call. `IOBinding` binds pre-allocated GPU memory pointers directly as inputs and outputs, eliminating host-device PCIe copies when tensors already reside on GPU.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question ONNX, TorchScript & TensorRT Export Quiz](/practice/quiz/nn06-06-onnx-torchscript-tensorrt/).

<details>
<summary><strong>1. Why does deploying raw eager PyTorch inside a Python web server struggle under high CPU concurrency?</strong></summary>

Python's Global Interpreter Lock (GIL) serializes Python bytecode execution across threads, and the PyTorch runtime carries gigabytes of training/autograd overhead unnecessary for inference.
</details>

<details>
<summary><strong>2. What is the key difference between `torch.jit.trace` and `torch.jit.script`?</strong></summary>

`trace` records operations executed on one sample input (missing untaken branches), whereas `script` parses the Python AST to preserve dynamic control flow (`if`, `while`, `for`).
</details>

<details>
<summary><strong>3. What does `onnx.checker.check_model()` verify?</strong></summary>

It validates the ONNX protobuf graph structure, tensor type/shape metadata, and opset operator schema compliance before deployment.
</details>

<details>
<summary><strong>4. What are vertical and horizontal layer fusion in NVIDIA TensorRT?</strong></summary>

Vertical fusion merges sequential ops (`Conv -> BatchNorm -> ReLU`) into one GPU kernel; horizontal fusion combines parallel layers with the same input and structure (e.g., Q/K/V projections) into a single wider kernel.
</details>

<details>
<summary><strong>5. Why must you call `model.eval()` before `torch.onnx.export()`?</strong></summary>

In `train()` mode, `Dropout` randomly zeros activations and `BatchNorm` uses batch statistics instead of frozen running stats, breaking deterministic inference parity.
</details>

<details>
<summary><strong>6. True or False: If a TensorRT optimization profile sets `Min=(1, 16)`, `Opt=(1, 128)`, `Max=(1, 512)`, passing a sequence length of `1024` will still run at peak speed.</strong></summary>

False: inputs outside `[Min, Max]` violate the compiled engine's workspace/buffer bounds and will fail or require falling back to a separate profile.
</details>

## References

- [PyTorch Automatic Mixed Precision (	orch.amp)](https://pytorch.org/docs/stable/amp.html)
- [PyTorch DistributedDataParallel (DDP)](https://pytorch.org/docs/stable/notes/ddp.html)
- [ONNX Runtime Quantization & Performance Tuning](https://onnxruntime.ai/docs/performance/quantization.html)

## Summary

- **Runtime Decoupling:** Exporting to ONNX Runtime or TensorRT removes Python's GIL and shrinks deployment footprints by an order of magnitude.
- **Tracing vs. Scripting Safety:** Never rely on unguarded tracing for dynamic control flow or variable shapes; declare `dynamic_axes` and test multiple input shapes.
- **Hardware-Specific Compilation:** TensorRT fuses vertical/horizontal layers, folds constants, and auto-tunes kernels for `(Min, Opt, Max)` profiles.
- **Zero-Copy & Parity Gates:** Verify `onnx.checker.check_model()`, assert `np.allclose` parity against PyTorch eager, and use `IOBinding` for GPU-resident serving.

---

This module is part of [Track 06: Neural Network Performance & Deployment](../README.md).
