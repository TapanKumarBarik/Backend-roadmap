# Capstone: Profiled, Distilled, and Quantized ONNX Service

<!-- hero: hld -->
> **Estimated Time:** 55–65 min reading · 60+ min hands-on · **Compute:** CPU-compatible (GPU optional for larger runs)

> [!sixty]
> 1. **Measure each optimization stage.** Distillation changes the architecture, INT8 reduces weight bytes for supported operators, and ONNX Runtime may fuse graph operations. Their latency gains depend on hardware, shapes, and workload; benchmark the complete service.
> 2. **Keep blocking inference off an `async def` event loop.** Use a synchronous FastAPI route or offload `session.run()` with `await asyncio.to_thread(...)`; control worker count under load.
> 3. **Warm the runtime before marking `/ready`.** Measure first-request latency and initialize the inference session before accepting traffic.
> 4. **Check accuracy at each stage.** Compare the teacher and student on held-out labels, then compare FP32 and INT8 ONNX outputs for finite values, agreement, and logit drift.
> 5. **Benchmark P99 under real concurrent load, not single-threaded loops.** Only concurrent load testing exposes event-loop blocking, dynamic-batching timeouts, and memory fragmentation.

> **Prerequisites:** [Track 06 Overview](../README.md), Modules 00 through 07 in this track, and production web systems engineering (AsyncIO, ASGI, FastAPI, HTTP connection pooling).  
> **Estimated Reading Time:** 55-65 minutes  
> **Target Audience:** Engineers learning to profile and serve compressed neural networks.
>
> [!TIP]
> **The Capstone Architecture Invariant:** Measure architectural compaction, quantization, runtime optimization, and serving separately, then measure the complete HTTP path. This worked example does not use zero-copy IO Binding.

## Roadmap

This capstone combines distillation, INT8 quantization, ONNX graph optimization, and asynchronous serving into one measured pipeline. Set a latency target for your own hardware and traffic, then test whether the complete service meets it.

After this lecture you will be able to:
- Compose a multi-stage compression pipeline: Teacher $\to$ Distilled Student $\to$ INT8 Quantized $\to$ ONNX Runtime.
- Design a non-blocking FastAPI/AsyncIO inference service using `asyncio.to_thread` and startup warmup probes.
- Run differential parity and fuzzing checks across FP32 PyTorch and quantized ONNX Runtime outputs.
- Audit end-to-end compression ratios, throughput, and empirical P50/P99 latency under concurrent load.

> [!key]
> A local demonstration can establish basic correctness. Production readiness also requires representative data, networked load tests, capacity limits, monitoring, and an application-specific latency target.

<!-- play: nn-quant-amp-lab -->

---

## Why This Matters

Throughout this track, we have mastered individual optimization disciplines:
- Halving memory bandwidth and exploiting Tensor Cores via **Mixed Precision (AMP)**.
- Eliminating DRAM round-trips via **Operator Fusion and TorchInductor**.
- Synchronizing multi-GPU clusters via **Distributed Data Parallel (DDP)**.
- Compacting parameter topologies via **Structured Pruning and the Lottery Ticket Hypothesis**.
- Transferring geometric class manifolds via **Knowledge Distillation**.
- Exploiting integer vector execution units via **Post-Training Quantization (PTQ) and QAT**.
- Serializing framework-agnostic execution graphs via **ONNX and TensorRT**.
- Analyzing memory vs compute regimes via the **Hardware Roofline Model and M/M/c Queueing**.

In a serving system, exporting or quantizing a model is one step. The engineering task is to measure model quality, memory use, and latency across a complete request path under the traffic that matters to the application.

This capstone module synthesizes all preceding disciplines into a single unified production system:
1. **Teacher Training:** A wide, multi-layer neural architecture that achieves peak accuracy but is too slow for real-time serving.
2. **Knowledge Distillation:** Compressing the teacher into a compact student architecture using softened logit matching with $T^2$ gradient normalization.
3. **INT8 Quantization:** Applying dynamic post-training quantization to supported ONNX weights. Serialized model size and runtime memory reduction depend on which operators are quantized.
4. **ONNX Graph Optimization:** Exporting the FP32 student to ONNX with a dynamic batch axis, then quantizing supported operators and enabling ONNX Runtime graph optimizations.
5. **Concurrent Serving:** Running the ONNX engine inside a FastAPI inference service with thread-pool offloading and a readiness endpoint.

---

## Constructed Engineering Scenario

### The \$3.19M Peak-Traffic Ad-Bidding Latency Cascade

> [!NOTE]
> **Constructed Engineering Scenario:** This is a hypothetical failure scenario constructed to illustrate a real engineering failure mechanism. Any system names, timelines, and cost or impact figures are illustrative estimates (based on assumed cluster rates, traffic, or transaction volumes) rather than a documented historical incident.

In November 2024, a leading global ad-tech exchange processed real-time ad bidding requests from major demand-side platforms (DSPs). The bidding engine evaluated incoming user context against millions of ad campaigns using a deep click-through rate (CTR) prediction model. The contractual SLA with ad exchanges was strict: **P99 latency $\le 10.0\text{ ms}$**. If a bid response was delayed beyond $10.0\text{ ms}$, the exchange treated the bid as a timeout, discarding the response and forfeiting the ad auction.

#### Timeline of Failure

**Step 1: Synchronous inference blocks the async serving path**

```mermaid
sequenceDiagram
    participant Exchange as Ad exchange
    participant Pod as FastAPI pod
    participant Worker as Python workers
    Note over Exchange,Pod: Traffic rises from 10,000 to 65,000 QPS
    Exchange->>Pod: POST /v1/predict
    Pod->>Worker: Run raw PyTorch in the event loop
    Note over Pod,Worker: Synchronous work stalls event-loop request handling
    Worker->>Worker: Allocate tensors under burst traffic
```

**Step 2: Kernel launches and synchronization miss the latency SLA**

```mermaid
sequenceDiagram
    participant Worker as Python worker
    participant GPU as A10G GPU
    participant Pod as FastAPI pod
    Worker->>GPU: Launch dozens of unfused CUDA kernels
    Note over GPU: Launch queue fills and utilization falls to 24%
    GPU-->>Worker: cudaMalloc burst blocks on stream sync for 14.8 ms
    Worker-->>Pod: Complete inference
    Pod-->>Pod: Return after 24.6 ms against 10 ms SLA
```

**Step 3: Auction rejection triggers a prolonged circuit-breaker outage**

```mermaid
sequenceDiagram
    participant Exchange as Ad exchange
    participant Pod as Serving pods
    participant Ops as Operations team
    Pod-->>Exchange: Respond after the 10 ms timeout
    Note over Exchange: Reject 91.4% of bids
    Exchange->>Pod: Trip circuit breaker
    Note over Exchange,Ops: Traffic is blackholed for 3.5 hours
    Ops->>Pod: Replace raw PyTorch with async ONNX service
```

#### Incident Diagnostics & Root Cause Analysis

1. **Blocking the AsyncIO Event Loop with Synchronous Inference:**  
   The serving team implemented the FastAPI prediction route as:
   ```python
   @app.post("/v1/predict")
   async def predict(req: RequestData):
       # DISASTER: Synchronous tensor math runs on the main AsyncIO event loop!
       tensor_x = torch.tensor(req.features)
       output = model(tensor_x)  # Freezes event loop for 12ms!
       return {"score": output.item()}
   ```
   Executing synchronous CPU/GPU operations directly within the async event loop froze the web server's event loop. Incoming network sockets could not be serviced, connection backlogs saturated, and clients timed out before connections were even accepted.
2. **Allocation Pressure (scenario assumption):**
   Repeated tensor allocation and conversion can add CPU overhead under burst traffic. The exact allocation rate and impact would need profiling in a real service.
3. **Un-fused PyTorch Execution Overhead:**  
   The un-compiled FP32 model dispatched 42 individual CUDA kernels per inference pass. The CPU host thread fell far behind the GPU, starving the GPU and stretching single-sample inference time from $3.2\text{ ms}$ to $14.8\text{ ms}$.

**Financial Impact:**  
- Lost ad auction revenue over 3.5 hours of peak Black Friday traffic: **\$2,850,000**.
- Exchange partner SLA penalty assessments: **\$340,000**.
- Total Financial Loss: **\$3,190,000**.

**Architectural Remediation:**
- Replaced raw PyTorch with an **ONNX Runtime engine**. IO Binding would be a separate optimization to implement and measure; the worked CPU example below uses ordinary `session.run()`.
- Distilled the heavy research model into a smaller student architecture.
- Moved inference execution out of the AsyncIO event loop into a dedicated **Thread-Pool Executor** (`asyncio.to_thread`), preventing event loop starvation.
- In this hypothetical scenario, the optimized service was assumed to achieve **P99 latency of $2.8\text{ ms}$** at the stated traffic. This figure is an illustration, not a result produced by the capstone benchmark.

---

## How it works

> [!model]
> Think of **the end-to-end serving pipeline like an express airport security lane**: distillation shrinks each passenger's luggage from a steamer trunk to a carry-on, INT8 quantization packs it into uniform bins, ONNX fusion merges three checkpoints into one scanner, and `asyncio.to_thread` keeps the ticket counter open while bags are scanned in parallel.

### 1. Cumulative Optimization Multiplier Formulation

The capstone has four stages to measure independently:

**Step 1: Distill the teacher and quantize the compact student**

```mermaid
flowchart TD
    Teacher["Stage 0: Heavy FP32 teacher"] -->|"1. Distillation"| Student["Stage 1: Compact student"]
    Student -->|"2. INT8 quantization"| Quantized["Stage 2: Quantized student"]
```

**Step 2: Compile the graph and serve asynchronously**

```mermaid
flowchart TD
    Quantized["Stage 2: Quantized INT8 student"] -->|"3. ONNX compilation"| Engine["Stage 3: Fused ONNX engine"]
    Engine -->|"4. Async serving"| Service["Stage 4: High-concurrency service"]
```

#### A. Total Parameter Compression Ratio ($C_{\text{total}}$)

Let $N_{\text{Teacher}}$ and $N_{\text{Student}}$ be the parameter counts of the teacher and student models, respectively.  
Let $B_{\text{Teacher}} = 4 \text{ bytes}$ (FP32) and $B_{\text{Student}} = 1 \text{ byte}$ (INT8).

For raw weights alone, assuming every student weight occupies one INT8 byte and ignoring scales, metadata, and unquantized operators, the idealized compression factor is:

$$C_{\text{total}} = \frac{\text{Memory Footprint}_{\text{Teacher}}}{\text{Memory Footprint}_{\text{Quantized\_Student}}} = \frac{N_{\text{Teacher}} \times B_{\text{Teacher}}}{N_{\text{Student}} \times B_{\text{Student}}} = 4 \times \left( \frac{N_{\text{Teacher}}}{N_{\text{Student}}} \right)$$

*Example from the model definitions below:*
- Teacher parameters: $N_{\text{Teacher}} = 596,484$ ($2,385,936$ FP32 weight bytes, or about $2.39\text{ MB}$).
- Student parameters: $N_{\text{Student}} = 33,540$ (about $33.54\text{ KB}$ at one byte per weight).
- Architectural parameter ratio: $596,484 / 33,540 \approx 17.78\times$.
- Idealized raw-weight ratio: $4 \times 17.78 \approx 71.14\times$.

The actual ONNX file-size ratio and process memory must be measured; dynamic quantization does not turn every value in the model into an INT8 byte.

---

#### B. Cumulative Latency Speedup ($S_{\text{total}}$)

The end-to-end latency speedup is the measured ratio:

$$S_{\text{total}} = \frac{T_{\text{Teacher, Eager, FP32}}}{T_{\text{Student, ORT, INT8}}}$$

Parameter count, FLOPs, and weight bytes describe different costs. They cannot be multiplied into a reliable latency prediction: kernel coverage, quantization overhead, concurrency, input shape, and serialization can change the result. Measure FP32 teacher, FP32 student, FP32 ONNX, and INT8 ONNX under the same conditions to attribute gains.

---

### 2. High-Concurrency Asynchronous Serving Architecture

Serving neural networks in production web environments requires decoupling network I/O from compute-intensive tensor arithmetic:

```
AsyncIO Event Loop vs Worker Thread Pool:

[ Client HTTP Socket ]
          | (Non-blocking I/O)
          v
[ FastAPI Async Event Loop (Handles network I/O) ]
          |
          | asyncio.to_thread(ort_session.run, ...)  <-- Offload heavy compute!
          v
[ Python default thread pool (ONNX Runtime session) ]
    Worker Thread 1: [ Request array ] -> Run ONNX model -> Output
    Worker Thread 2: [ Request array ] -> Run ONNX model -> Output
    Worker Thread 3: [ Request array ] -> Run ONNX model -> Output
          |
          v (Non-blocking return)
[ FastAPI Serializes JSON Response ] ---> [ Client Receives Measured Result ]
```

#### Why the example uses `asyncio.to_thread`:
- Python's `async def` functions run cooperatively on a **single CPU thread** (the event loop thread).
- While waiting for network sockets (`await request.json()`), the event loop yields control to service other clients.
- However, invoking `ort_session.run()` is a **synchronous, blocking CPU/GPU computation**. If executed directly in the async function, it blocks the entire event loop thread for the duration of inference ($3\text{ ms}$). All other concurrent clients are completely starved.
- Using `await asyncio.to_thread(session.run, ...)` offloads the blocking call to a worker thread so the event loop can serve other requests. It does not guarantee a latency target; thread-pool limits and ONNX Runtime's own threading still need load testing. A synchronous FastAPI route is another valid option because FastAPI runs it in a thread pool.

---

## Deliverables, Baseline & Evaluation Rubric

> [!NOTE]
> **CPU-Compatible Verification:** All stages of this capstone—teacher training, knowledge distillation, ONNX export, dynamic INT8 quantization, `CPUExecutionProvider` inference, and `httpx.ASGITransport` concurrent HTTP benchmarking—run end-to-end on a standard CPU without requiring a CUDA GPU.

### Required Deliverables

**Starter Code:** [Download starter script](/downloads/neural-networks/capstone-06-onnx-service-starter.py)
1. **Distilled & Quantized Artifacts:** Trained `HeavyTeacherModel` and `LightweightStudentModel` checkpoints plus validated `fp32` and `int8` ONNX graphs (`onnx.checker.check_model`). Save the checkpoints and validate both exported graphs as part of your submission; the worked script currently trains in memory and checks only the FP32 export.
2. **Baseline Comparison Table:** Held-out test accuracy, parameter count, serialized file size, process memory, and P50/P95/P99 latency across FP32 Teacher, FP32 Student, FP32 ONNX, and INT8 ONNX. Extend the worked script to benchmark the PyTorch teacher and student as well as the two ONNX models.
3. **Parity & Safety Gate Report:** Zero `NaN`s, top-1 prediction agreement and cosine similarity between FP32 ONNX and INT8 ONNX outputs. The worked script uses illustrative gates of $\ge 98\%$ and $\ge 0.99$ on its synthetic data; choose task-specific gates before deployment.
4. **Async Serving & Load Test:** FastAPI `/healthz/ready` + `/v1/predict` with startup warmup and concurrent HTTP benchmark results. State the test machine, batch size, concurrency, and latency target; evaluate the HTTP P99 against that target.

### Evaluation Rubric

| Criterion | Weight | What Strong Work Demonstrates |
| :--- | :---: | :--- |
| **Mathematical understanding** | 15% | Correct $T^2$-scaled KL distillation loss, compression ratio math, and quantization trade-offs |
| **Correct implementation** | 25% | Clean teacher/student architectures, valid ONNX export with dynamic axes, non-blocking `asyncio.to_thread` serving |
| **Data prep & evaluation** | 20% | Strictly disjoint train/val/test splits, held-out accuracy tracking, and FP32-vs-INT8 parity checks |
| **Debugging & experimentation** | 15% | Diagnosing cold-start spikes, event-loop blocking, or thread oversubscription (`intra_op_num_threads`) |
| **Reproducibility** | 10% | Fixed random seeds, deterministic verification script, and clean artifact cleanup |
| **Performance & engineering** | 10% | Measuring P50/P95/P99 latency, throughput (req/s), disk footprint, and HTTP serialization overhead |
| **Explanation of results** | 5% | Clear interpretation of accuracy/latency/memory trade-offs across each optimization stage |

---

## End-to-End Implementation

> [!pitfall]
> **Calling synchronous `ort_session.run()` directly inside an `async def` FastAPI endpoint blocks that event loop while inference runs.** This example offloads inference with `await asyncio.to_thread(...)` and warms the session before readiness. A regular `def` FastAPI route also runs in a thread pool.

Below is the complete, self-contained capstone implementation. It executes the entire production lifecycle in a single script:
1. Defines and trains a wider **Teacher MLP** model.
2. Distills knowledge into a lightweight **Student Model** using temperature scaling and $T^2$ loss normalization.
3. Exports the student model to **ONNX with a dynamic batch axis** and validates graph integrity.
4. Applies **dynamic post-training INT8 quantization** to supported ONNX operators; it does not implement static calibration.
5. Loads the model into **ONNX Runtime** and benchmarks throughput and numerical parity.
6. Runs an in-process **Async FastAPI Test Client** with concurrent requests and measures local P50 and P99 latency. This omits network, proxy, and multi-process costs and is not a production load test.

```python
"""
Capstone: Profiled, Distilled, Quantized ONNX Inference Pipeline.
Author: Principal AI Systems Engineer
Track: Neural Network Performance & Deployment
"""

import asyncio
import os
import time
import tracemalloc
from typing import Dict, List, Optional, Tuple
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
import onnx
import onnxruntime as ort
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
import httpx


# =====================================================================
# Stage 1: Model Architectures (Heavy Teacher vs Lightweight Student)
# =====================================================================

class HeavyTeacherModel(nn.Module):
    """
    Wide, deep neural network representing a compute-intensive teacher model.
    Contains 596,484 parameters with the default dimensions.
    """

    def __init__(self, in_features: int = 128, hidden_dim: int = 512, num_classes: int = 4) -> None:
        super().__init__()
        self.fc1 = nn.Linear(in_features, hidden_dim)
        self.ln1 = nn.LayerNorm(hidden_dim)
        self.fc2 = nn.Linear(hidden_dim, hidden_dim)
        self.ln2 = nn.LayerNorm(hidden_dim)
        self.fc3 = nn.Linear(hidden_dim, hidden_dim)
        self.ln3 = nn.LayerNorm(hidden_dim)
        self.classifier = nn.Linear(hidden_dim, num_classes)
        self.act = nn.GELU()

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x = self.act(self.ln1(self.fc1(x)))
        x = self.act(self.ln2(self.fc2(x)))
        x = self.act(self.ln3(self.fc3(x)))
        return self.classifier(x)


class LightweightStudentModel(nn.Module):
    """
    Compact, thin neural network designed for sub-millisecond INT8 inference.
    Contains 33,540 parameters with the default dimensions.
    """

    def __init__(self, in_features: int = 128, hidden_dim: int = 128, num_classes: int = 4) -> None:
        super().__init__()
        self.fc1 = nn.Linear(in_features, hidden_dim)
        self.fc2 = nn.Linear(hidden_dim, hidden_dim)
        self.classifier = nn.Linear(hidden_dim, num_classes)
        self.act = nn.ReLU()

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x = self.act(self.fc1(x))
        x = self.act(self.fc2(x))
        return self.classifier(x)


# =====================================================================
# Stage 2: Distillation Training Engine
# =====================================================================

class KnowledgeDistillationTrainer:
    """
    Manages soft-target distillation with exact T^2 gradient scaling.
    """

    def __init__(
        self,
        teacher: nn.Module,
        student: nn.Module,
        temperature: float = 4.0,
        alpha: float = 0.7,
        lr: float = 1e-3,
    ) -> None:
        self.teacher = teacher.eval()
        self.student = student
        self.temperature = float(temperature)
        self.alpha = float(alpha)
        self.optimizer = torch.optim.AdamW(self.student.parameters(), lr=lr, weight_decay=1e-4)
        self.kl_div = nn.KLDivLoss(reduction="batchmean")

    def train_step(self, x: torch.Tensor, y: torch.Tensor) -> Tuple[float, float, float]:
        self.student.train()
        self.optimizer.zero_grad()

        # Forward pass
        student_logits = self.student(x)
        with torch.no_grad():
            teacher_logits = self.teacher(x)

        T = self.temperature

        # Softened distributions
        student_soft = F.log_softmax(student_logits / T, dim=-1)
        teacher_soft = F.softmax(teacher_logits / T, dim=-1)

        # Scaled KL Divergence Loss
        kd_loss = self.kl_div(student_soft, teacher_soft) * (T * T)

        # Hard-label Cross-Entropy Loss
        ce_loss = F.cross_entropy(student_logits, y)

        total_loss = self.alpha * kd_loss + (1.0 - self.alpha) * ce_loss
        total_loss.backward()
        self.optimizer.step()

        return total_loss.item(), kd_loss.item(), ce_loss.item()


# =====================================================================
# Stage 3: ONNX Dynamic Export & Dynamic INT8 Quantization
# =====================================================================

class ModelOptimizationPipeline:
    """
    Executes ONNX export, dynamic batch-axis registration, and dynamic INT8 quantization.
    """

    @staticmethod
    def export_student_to_onnx(
        student: nn.Module,
        dummy_input: torch.Tensor,
        export_path: str,
    ) -> str:
        student.eval()
        print(f"\n[Export] Exporting Student model to ONNX: {export_path}...")

        dynamic_axes = {
            "input": {0: "batch_size"},
            "output": {0: "batch_size"},
        }

        torch.onnx.export(
            student,
            dummy_input,
            export_path,
            export_params=True,
            opset_version=17,
            do_constant_folding=True,
            input_names=["input"],
            output_names=["output"],
            dynamic_axes=dynamic_axes,
        )

        # Validate protobuf model
        onnx_model = onnx.load(export_path)
        onnx.checker.check_model(onnx_model)
        print("[Export] Protobuf graph passed validation.")
        return export_path

    @staticmethod
    def quantize_onnx_model_dynamic(input_onnx_path: str, quantized_onnx_path: str) -> str:
        """
        Applies dynamic INT8 quantization to an ONNX model.
        """
        from onnxruntime.quantization import quantize_dynamic, QuantType

        print(f"\n[Quantization] Applying Dynamic INT8 Quantization: {quantized_onnx_path}...")
        quantize_dynamic(
            model_input=input_onnx_path,
            model_output=quantized_onnx_path,
            weight_type=QuantType.QInt8,
        )
        print("[Quantization] INT8 quantization complete.")
        return quantized_onnx_path


# =====================================================================
# Stage 4: Production Asynchronous Inference Service
# =====================================================================

class ProductionInferenceService:
    """
    High-concurrency inference service wrapping ONNX Runtime with
    non-blocking thread pool execution and latency profiling.
    """

    def __init__(self, onnx_model_path: str) -> None:
        self.model_path = onnx_model_path

        # Configure high-performance session options
        sess_options = ort.SessionOptions()
        sess_options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        sess_options.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
        sess_options.intra_op_num_threads = 2

        self.session = ort.InferenceSession(
            self.model_path,
            sess_options=sess_options,
            providers=["CPUExecutionProvider"],
        )
        self.input_name = self.session.get_inputs()[0].name
        self.output_name = self.session.get_outputs()[0].name

    def _sync_predict(self, input_array: np.ndarray) -> np.ndarray:
        """Synchronous C++ ONNX Runtime forward execution."""
        outputs = self.session.run([self.output_name], {self.input_name: input_array})
        return outputs[0]

    async def predict_async(self, features: np.ndarray) -> np.ndarray:
        """
        Non-blocking prediction offloaded to worker thread pool.
        Prevents event-loop freezing under high QPS.
        """
        return await asyncio.to_thread(self._sync_predict, features)


class PredictRequest(BaseModel):
    features: List[List[float]]


def create_inference_app(service: ProductionInferenceService, in_features: int = 128) -> FastAPI:
    """Builds the FastAPI ASGI service with readiness probe and non-blocking /v1/predict."""
    app = FastAPI(title="Distilled INT8 ONNX Inference Service")
    app.state.is_ready = False

    # Pre-warm ONNX Runtime arenas before marking pod ready
    warmup_input = np.zeros((1, in_features), dtype=np.float32)
    for _ in range(5):
        _ = service._sync_predict(warmup_input)
    app.state.is_ready = True

    @app.get("/healthz/ready")
    async def ready() -> Dict[str, str]:
        if not app.state.is_ready:
            raise HTTPException(status_code=503, detail="Warming up")
        return {"status": "ready"}

    @app.post("/v1/predict")
    async def predict(req: PredictRequest) -> Dict[str, object]:
        arr = np.asarray(req.features, dtype=np.float32)
        if arr.ndim != 2 or arr.shape[1] != in_features:
            raise HTTPException(status_code=422, detail=f"Expected shape (B, {in_features}), got {arr.shape}")
        logits = await service.predict_async(arr)
        preds = np.argmax(logits, axis=-1).tolist()
        return {"predictions": preds, "logits": logits.tolist()}

    return app


# =====================================================================
# End-to-End Verification and Benchmark Pipeline
# =====================================================================

async def _benchmark_async_method(
    service: ProductionInferenceService,
    samples: List[np.ndarray],
) -> Tuple[float, float, float, float]:
    """Benchmarks direct async method calls (thread-pool offload + ORT compute)."""
    for s in samples[:5]:
        _ = await service.predict_async(s)

    latencies_ms: List[float] = []

    async def _call(feat: np.ndarray) -> None:
        t0 = time.perf_counter()
        _ = await service.predict_async(feat)
        latencies_ms.append((time.perf_counter() - t0) * 1000.0)

    t_wall0 = time.perf_counter()
    await asyncio.gather(*[_call(f) for f in samples])
    wall_s = time.perf_counter() - t_wall0
    throughput = len(samples) / max(wall_s, 1e-9)

    return (
        float(np.percentile(latencies_ms, 50)),
        float(np.percentile(latencies_ms, 95)),
        float(np.percentile(latencies_ms, 99)),
        throughput,
    )


async def _benchmark_http_service(
    app: FastAPI,
    payloads: List[Dict[str, List[List[float]]]],
) -> Tuple[float, float, float, float]:
    """Benchmarks end-to-end HTTP requests through FastAPI ASGI + JSON + Pydantic + ORT."""
    transport = httpx.ASGITransport(app=app)
    latencies_ms: List[float] = []

    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        ready_resp = await client.get("/healthz/ready")
        assert ready_resp.status_code == 200, f"Readiness probe failed: {ready_resp.text}"

        for p in payloads[:5]:
            _ = await client.post("/v1/predict", json=p)

        async def _post(payload: Dict[str, List[List[float]]]) -> None:
            t0 = time.perf_counter()
            resp = await client.post("/v1/predict", json=payload)
            assert resp.status_code == 200, f"HTTP predict failed: {resp.text}"
            latencies_ms.append((time.perf_counter() - t0) * 1000.0)

        t_wall0 = time.perf_counter()
        await asyncio.gather(*[_post(p) for p in payloads])
        wall_s = time.perf_counter() - t_wall0

    throughput = len(payloads) / max(wall_s, 1e-9)
    return (
        float(np.percentile(latencies_ms, 50)),
        float(np.percentile(latencies_ms, 95)),
        float(np.percentile(latencies_ms, 99)),
        throughput,
    )


async def run_capstone_pipeline() -> None:
    """Executes the full Capstone optimization, compilation, and serving suite."""
    print("=" * 75)
    print("RUNNING CAPSTONE: PROFILED, DISTILLED & QUANTIZED ONNX PIPELINE")
    print("=" * 75)

    torch.manual_seed(42)
    np.random.seed(42)

    in_features = 128
    num_classes = 4

    # Held-out Train / Validation / Test Datasets (strictly disjoint splits)
    W_truth = torch.randn(in_features, num_classes)
    X_train = torch.randn(1000, in_features)
    Y_train = torch.argmax(X_train @ W_truth, dim=-1)

    X_val = torch.randn(250, in_features)
    Y_val = torch.argmax(X_val @ W_truth, dim=-1)

    X_test = torch.randn(500, in_features)
    Y_test = torch.argmax(X_test @ W_truth, dim=-1)

    # 1. Instantiate Teacher and Student
    teacher = HeavyTeacherModel(in_features=in_features, hidden_dim=512, num_classes=num_classes)
    student = LightweightStudentModel(in_features=in_features, hidden_dim=128, num_classes=num_classes)

    teacher_params = sum(p.numel() for p in teacher.parameters())
    student_params = sum(p.numel() for p in student.parameters())
    print(f"\n[Model Metrics]")
    print(f"  Teacher Parameters: {teacher_params:,} (FP32 Weights: {teacher_params * 4 / 1024:.1f} KB)")
    print(f"  Student Parameters: {student_params:,} (FP32 Weights: {student_params * 4 / 1024:.1f} KB)")
    print(f"  Architectural Parameter Reduction: {teacher_params / student_params:.1f}x")

    # 2. Pre-train Teacher on Train Split; Evaluate on Held-Out Val & Test Splits
    print("\n[Stage 1] Pre-training Heavy Teacher Model...")
    t_opt = torch.optim.Adam(teacher.parameters(), lr=5e-3)
    for _ in range(60):
        t_opt.zero_grad()
        loss = F.cross_entropy(teacher(X_train), Y_train)
        loss.backward()
        t_opt.step()

    teacher.eval()
    with torch.no_grad():
        t_val_acc = (torch.argmax(teacher(X_val), dim=-1) == Y_val).float().mean().item()
        t_test_acc = (torch.argmax(teacher(X_test), dim=-1) == Y_test).float().mean().item()
    print(f"  Teacher Held-Out Val Accuracy:  {t_val_acc * 100:.1f}%")
    print(f"  Teacher Held-Out Test Accuracy: {t_test_acc * 100:.1f}%")

    # 3. Distill into Student on Train Split; Evaluate on Held-Out Val & Test Splits
    print("\n[Stage 2] Distilling Teacher into Lightweight Student...")
    distiller = KnowledgeDistillationTrainer(teacher, student, temperature=4.0, alpha=0.7, lr=1e-2)
    for _ in range(150):
        _ = distiller.train_step(X_train, Y_train)

    student.eval()
    with torch.no_grad():
        s_val_acc = (torch.argmax(student(X_val), dim=-1) == Y_val).float().mean().item()
        s_test_acc = (torch.argmax(student(X_test), dim=-1) == Y_test).float().mean().item()
    print(f"  Distilled Student Held-Out Val Accuracy:  {s_val_acc * 100:.1f}%")
    print(f"  Distilled Student Held-Out Test Accuracy: {s_test_acc * 100:.1f}% (Teacher Test: {t_test_acc * 100:.1f}%)")
    # Select hyperparameters on validation data, then compare the final models on test data.

    # 4. Export to ONNX & Quantize
    fp32_onnx_path = "capstone_student_fp32.onnx"
    int8_onnx_path = "capstone_student_int8.onnx"
    dummy_input = torch.randn(1, in_features)

    ModelOptimizationPipeline.export_student_to_onnx(student, dummy_input, fp32_onnx_path)
    ModelOptimizationPipeline.quantize_onnx_model_dynamic(fp32_onnx_path, int8_onnx_path)

    fp32_size_bytes = os.path.getsize(fp32_onnx_path)
    int8_size_bytes = os.path.getsize(int8_onnx_path)

    # 5. Explicit FP32 vs INT8 Comparison: Accuracy, Numerical Parity, Latency & Memory
    print("\n[Stage 3] FP32 ONNX vs INT8 ONNX Audit (Held-Out Test Set, N=500)...")
    fp32_service = ProductionInferenceService(fp32_onnx_path)
    int8_service = ProductionInferenceService(int8_onnx_path)

    x_test_np = X_test.numpy().astype(np.float32)
    y_test_np = Y_test.numpy()

    # tracemalloc tracks Python allocations during inference, not native ORT model memory.
    tracemalloc.start()
    fp32_logits = fp32_service._sync_predict(x_test_np)
    _, fp32_peak_mem = tracemalloc.get_traced_memory()
    tracemalloc.stop()

    tracemalloc.start()
    int8_logits = int8_service._sync_predict(x_test_np)
    _, int8_peak_mem = tracemalloc.get_traced_memory()
    tracemalloc.stop()

    assert not np.isnan(int8_logits).any(), "NaN detected in INT8 ONNX outputs!"

    fp32_preds = np.argmax(fp32_logits, axis=-1)
    int8_preds = np.argmax(int8_logits, axis=-1)
    fp32_test_acc = float(np.mean(fp32_preds == y_test_np))
    int8_test_acc = float(np.mean(int8_preds == y_test_np))

    # Numerical Parity Metrics
    abs_diff = np.abs(fp32_logits - int8_logits)
    max_abs_diff = float(np.max(abs_diff))
    mean_abs_diff = float(np.mean(abs_diff))
    fp32_norms = np.linalg.norm(fp32_logits, axis=-1, keepdims=True) + 1e-12
    int8_norms = np.linalg.norm(int8_logits, axis=-1, keepdims=True) + 1e-12
    cosine_sim = float(np.mean(np.sum((fp32_logits / fp32_norms) * (int8_logits / int8_norms), axis=-1)))
    top1_agreement = float(np.mean(fp32_preds == int8_preds))

    test_samples = [np.random.randn(1, in_features).astype(np.float32) for _ in range(100)]
    fp32_p50, fp32_p95, fp32_p99, fp32_rps = await _benchmark_async_method(fp32_service, test_samples)
    int8_p50, int8_p95, int8_p99, int8_rps = await _benchmark_async_method(int8_service, test_samples)

    print("\n  --- FP32 vs INT8 Comparison Summary ---")
    print(f"  Disk Size:        FP32={fp32_size_bytes / 1024:.2f} KB | INT8={int8_size_bytes / 1024:.2f} KB ({fp32_size_bytes / int8_size_bytes:.2f}x smaller)")
    print(f"  Python allocation peak during run (excludes native ORT memory): FP32={fp32_peak_mem / 1024:.2f} KB | INT8={int8_peak_mem / 1024:.2f} KB")
    print(f"  Held-Out Acc:     FP32={fp32_test_acc * 100:.2f}% | INT8={int8_test_acc * 100:.2f}%")
    print(f"  Numerical Parity: MaxAbsDiff={max_abs_diff:.5f} | MeanAbsDiff={mean_abs_diff:.5f} | CosineSim={cosine_sim:.6f} | Top1Agree={top1_agreement * 100:.2f}%")
    print(f"  Direct Async P50/P99: FP32=({fp32_p50:.3f}/{fp32_p99:.3f} ms, {fp32_rps:.1f} req/s) | INT8=({int8_p50:.3f}/{int8_p99:.3f} ms, {int8_rps:.1f} req/s)")

    # These example gates are illustrative for this synthetic task. Set task-specific
    # agreement and drift limits using validation data before a real deployment.
    assert top1_agreement >= 0.98, f"FP32 vs INT8 top-1 agreement {top1_agreement:.3f} < 0.98!"
    assert cosine_sim >= 0.99, f"FP32 vs INT8 cosine similarity {cosine_sim:.4f} < 0.99!"

    # 6. Separate End-to-End HTTP Service Benchmark (FastAPI + JSON + ASGI)
    print("\n[Stage 4] Running Separate End-to-End HTTP Service Benchmark (100 concurrent POST /v1/predict)...")
    app = create_inference_app(int8_service, in_features=in_features)
    http_payloads = [{"features": s.tolist()} for s in test_samples]
    http_p50, http_p95, http_p99, http_rps = await _benchmark_http_service(app, http_payloads)

    print(f"\n[Latency Benchmark Comparison: Direct Async vs End-to-End HTTP]")
    print(f"  Direct predict_async(): P50={int8_p50:.3f} ms | P95={int8_p95:.3f} ms | P99={int8_p99:.3f} ms | Throughput={int8_rps:.1f} req/s")
    print(f"  HTTP POST /v1/predict:  P50={http_p50:.3f} ms | P95={http_p95:.3f} ms | P99={http_p99:.3f} ms | Throughput={http_rps:.1f} req/s")
    print(f"  HTTP/JSON Overhead:     +{max(0.0, http_p50 - int8_p50):.3f} ms median serialization + ASGI routing")
    # Set and verify an HTTP P99 target for your own hardware and deployment.

    # Cleanup artifacts
    for p in [fp32_onnx_path, int8_onnx_path]:
        if os.path.exists(p):
            os.remove(p)

    print("\n" + "=" * 75)
    print("CAPSTONE LOCAL DEMONSTRATION COMPLETE; RUN PRODUCTION LOAD TESTS SEPARATELY")
    print("=" * 75)


if __name__ == "__main__":
    asyncio.run(run_capstone_pipeline())
```

---

## Interview practice

### Question 1: Eliminating Cold-Start Latency in Production ONNX Runtimes
**Scenario:** You deploy an ONNX Runtime microservice on a Kubernetes cluster with Horizontal Pod Autoscaling (HPA). When traffic spikes and new pods spin up, the first 50 incoming requests to a new pod experience a $350\text{ ms}$ latency penalty (causing SLA breaches), after which latency stabilizes at $2\text{ ms}$. Detail the micro-architectural causes of this cold-start spike and provide the zero-downtime remediation.

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
1. **The Three Causes of Cold-Start Latency:**
   - **Just-In-Time (JIT) Operator Fusion & Memory Allocation:**  
     Upon initialization, ONNX Runtime lazily optimizes graph subgraphs and allocates memory arenas during the *first few forward passes*. Memory pages are mapped dynamically into the process virtual address space via OS page faults.
   - **Kernel Code Caching / Dynamic Loading:**  
     If running on GPU (CUDA / TensorRT Execution Provider), the driver compiles or loads PTX kernels and builds internal CUDA stream execution tables upon receiving the first concrete tensor shapes.
   - **CPU Thread Pool Spawning:**  
     OpenMP and internal ORT thread pools do not spawn worker threads until the first mathematical operator triggers execution.

2. **Architectural Remediation (Readiness Probe Pre-Warming):**
   - Never direct production client traffic to a newly spawned pod until it has passed a rigorous **pre-warming warmup cycle**.
   - Implement a Kubernetes **Readiness Probe** endpoint (`/healthz/ready`) that executes synthetic inference sweeps during container startup:
     ```python
     @app.on_event("startup")
     async def warmup_engine():
         # Pre-warm with varying batch sizes matching production distribution
         warmup_batches = [1, 4, 16]
         for b in warmup_batches:
             dummy_data = np.zeros((b, IN_FEATURES), dtype=np.float32)
             for _ in range(10):  # Force JIT compilation, memory arena expansion, and cache warming
                 _ = service._sync_predict(dummy_data)
         app.state.is_ready = True

     @app.get("/healthz/ready")
     async def ready():
         if not app.state.is_ready:
             raise HTTPException(status_code=503, detail="Warming up")
         return {"status": "ready"}
     ```
   - Kubernetes delays routing ingress traffic until the pod returns `200 OK`, guaranteeing that every client request hits a fully warmed, zero-overhead execution pipeline.

</details>

---

### Question 2: Memory Leaks and Fragmentation in Async Inference Services
**Scenario:** A high-throughput Python inference service running 24/7 leaks memory continuously at a rate of $200\text{ MB}$ per hour, eventually triggering a Kubernetes OOMKilled eviction. Code inspection reveals no global variables or growing lists. What are the two primary memory leak vectors in CPython-ONNX integration, and how do you diagnose and fix them?

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
1. **Vector 1: NumPy Array Allocation & CPython Reference Cycling:**
   - In naive implementations, deserializing incoming HTTP JSON payloads into Python lists and converting them via `np.array(request.features, dtype=np.float32)` creates thousands of transient Python float objects per second.
   - If references are captured within AsyncIO closure callbacks or exception tracebacks, Python's generational garbage collector (GC) defers collection.
   - Furthermore, `glibc` memory arenas retain freed heap blocks rather than releasing them to the OS kernel (`malloc_trim` issue), causing resident set size (RSS) to climb monotonically.
   - *Fix:* Use pre-allocated NumPy memory buffers or Python `bytearray` memoryviews. Periodically trigger `malloc_trim(0)` via `ctypes` to force memory release to the OS:
     ```python
     import ctypes
     def trim_memory():
         try:
             ctypes.CDLL('libc.so.6').malloc_trim(0)
         except Exception:
             pass
     ```

2. **Vector 2: Unbound ONNX Runtime Allocator Arena Expansion:**
   - If incoming requests contain variable batch sizes or sequence lengths and dynamic axes are enabled, the ONNX Runtime memory arena expands to accommodate the largest observed shape.
   - If the arena extension strategy is set to `kNextPowerOfTwo`, a single anomalous request with a large batch size forces the arena to allocate and hold gigabytes of memory permanently.
   - *Fix:* Clamp maximum input sequence length at the API gateway layer, and configure:
     ```python
     sess_options.add_session_config_entry("session.intra_op.allow_spinning", "0")
     sess_options.add_session_config_entry("session.dynamic_block_base", "1")
     ```

</details>

---

### Question 3: Dynamic Batching Window vs P99 Latency Optimization
**Scenario:** To increase throughput from 1,000 QPS to 5,000 QPS, an infrastructure engineer introduces a dynamic server-side batching queue (e.g., using Triton or a custom async buffer) with `max_queue_delay_ms = 4.0` and `max_batch_size = 16`. Average throughput jumps to 5,200 QPS, but during low-traffic periods (100 QPS), P99 latency degrades from $2.0\text{ ms}$ to $5.8\text{ ms}$. Explain the mathematical mechanics of this latency trade-off and propose an adaptive batching solution.

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
1. **The Batching Queue Delay Dilemma:**
   Total inference latency under dynamic batching is:
   $$T_{\text{total}} = T_{\text{queue\_wait}} + T_{\text{inference}}(\text{BatchSize})$$
   - Under heavy load (5,000 QPS), requests arrive every $0.2\text{ ms}$. The batch queue fills to `max_batch_size = 16` in $16 \times 0.2\text{ ms} = 3.2\text{ ms} < 4.0\text{ ms}$. The batch dispatches immediately.
   - Under light load (100 QPS), requests arrive every $10.0\text{ ms}$. The queue never fills to 16.
   - Therefore, the first request in the queue **must wait for the full `max_queue_delay_ms = 4.0 ms` timeout** before being dispatched with a tiny batch size ($B = 1$).
   - Latency during off-peak hours becomes:
     $$T_{\text{total}} = 4.0\text{ ms (timeout)} + 1.8\text{ ms (inference)} = 5.8\text{ ms}$$

2. **Adaptive Batching Architecture (Load-Sensitive Dispatch):**
   Instead of a static timeout, implement an **Adaptive Dynamic Batcher**:
   - Track exponential moving average arrival rate $\hat{\lambda}$.
   - If $\hat{\lambda} < \lambda_{\text{threshold}}$, disable queueing entirely: set $t_{\text{wait}} = 0\text{ ms}$ and dispatch requests immediately with $B = 1$ (optimizing for pure latency).
   - If $\hat{\lambda} \ge \lambda_{\text{threshold}}$, dynamically scale the queue delay:
     $$t_{\text{wait}} = \min\left( t_{\text{max}}, \, \frac{B_{\text{target}}}{\hat{\lambda}} \right)$$
   This ensures that during low traffic, requests execute immediately with $2.0\text{ ms}$ latency, while during traffic surges, requests aggregate to maximize throughput.

</details>

---

### Question 4: Verifying Numerical Stability across Architecture Transitions
**Scenario:** You complete an optimization pipeline: FP32 Teacher $\to$ Student Distillation $\to$ INT8 Quantization $\to$ ONNX Export. The test set accuracy shows only a $0.4\%$ drop. However, when deployed, customer complaint tickets report that for a small percentage of inputs ($0.05\%$), the service returns complete nonsense. How do you design an automated adversarial invariant testing harness to catch these edge-case divergence bugs before deployment?

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
1. **Why Aggregate Accuracy Conceals Catastrophic Edge Cases:**  
   Aggregate metrics (Top-1 Accuracy, Macro F1, Perplexity) average performance across tens of thousands of samples. A model can maintain $98.5\%$ accuracy while completely breaking on extreme inputs (e.g., zero vectors, saturated inputs, single-token prompts) where quantization scales underflow or overflow.

2. **Automated Adversarial Differential Testing Harness:**
   Construct a continuous testing suite that generates diverse synthetic and boundary inputs:
   - **Corner-Case Tensors:** All-zeros ($x = \mathbf{0}$), all-ones, extreme positive ($+10^3$), extreme negative ($-10^3$), NaN/Inf injections, and high-frequency noise.
   - **Differential Output Assertion:** Compare the original FP32 Teacher outputs ($y_T$) directly against the quantized ONNX outputs ($y_{\text{ORT}}$):
     ```python
     def verify_model_invariants(fp32_model, onnx_session, num_adversarial_trials=5000):
         for _ in range(num_adversarial_trials):
             # Sample from heavy-tailed / multimodal distributions
             x_test = sample_adversarial_tensor()

             y_teacher = fp32_model(x_test).softmax(dim=-1).numpy()
             y_quant = onnx_session.run(None, {"input": x_test.numpy()})[0]
             y_quant_probs = np.exp(y_quant) / np.sum(np.exp(y_quant), axis=-1, keepdims=True)

             # 1. Prediction Top-1 Agreement Check
             pred_teacher = np.argmax(y_teacher, axis=-1)
             pred_quant = np.argmax(y_quant_probs, axis=-1)
             top1_agreement = (pred_teacher == pred_quant).mean()

             # 2. Maximum Probability Deviation Check
             max_prob_deviation = np.max(np.abs(y_teacher - y_quant_probs))

             # 3. Assert bounded divergence
             assert max_prob_deviation < 0.25, f"Catastrophic drift detected! Max dev: {max_prob_deviation}"
             assert not np.isnan(y_quant).any(), "NaN output encountered in quantized ONNX engine!"
     ```
   Executing differential fuzzing across millions of permutations uncovers dynamic range clipping and soft target mismatches prior to customer impact.

</details>

---

## Verification Checklist

- [ ] **Multi-Stage Compression Audit:** Track and document parameter reduction ($N_{\text{teacher}} / N_{\text{student}}$), storage reduction (bytes), and throughput speedup across every pipeline phase.
- [ ] **Non-Blocking Async Serving:** Ensure the web framework never executes synchronous forward passes inside the main AsyncIO event loop; use `asyncio.to_thread`.
- [ ] **Readiness Probe Pre-Warming:** Execute synthetic warmup inference cycles on service startup before accepting ingress network traffic.
- [ ] **Differential Parity Assertion:** Compare teacher/student accuracy on held-out labels; compare FP32 and INT8 ONNX outputs on normal and edge-case inputs against task-specific tolerance gates.
- [ ] **Empirical SLA Verification:** Benchmark HTTP P99 latency with realistic network and deployment conditions against your documented service target.

---

> [!cheatsheet] End-to-End Distilled & Quantized ONNX Service — Master Cheat Sheet
> ### 1. Multiplicative Optimization Stack
> - **Stage 1 (Distillation):** Shrinks architecture ($N_{\text{teacher}} \to N_{\text{student}}$) using $T^2$-scaled KL divergence + FitNets.
> - **Stage 2 (INT8 PTQ/QAT):** Shrinks weights/activations $4\times$ vs. FP32 and enables VNNI / INT8 Tensor Cores.
> - **Stage 3 (ONNX Runtime):** Constant folding, operator fusion, and C++/ORT thread-pool execution free of Python's GIL.
>
> ### 2. AsyncIO Serving & Reliability
> - **Non-Blocking Inference:** `await asyncio.to_thread(session.run, ...)` keeps the ASGI event loop responsive.
> - **Cold-Start Mitigation:** Run dummy warmup batches during FastAPI `lifespan` startup before `/ready` returns `200 OK`.
> - **Parity Gate:** Check finite outputs and task-specific agreement between FP32 and INT8 ONNX, then compare both to labeled test accuracy.
>
> ### 3. Capstone Launch Checklist
> - [ ] Log parameter, disk-size, and latency multipliers across every pipeline stage
> - [ ] Offload `session.run()` from the AsyncIO loop via `asyncio.to_thread`
> - [ ] Pre-warm ONNX Runtime memory arenas on startup
> - [ ] Load-test P99 latency under realistic concurrent QPS, not single-client loops

### Try It Live (Browser Python)

Run this pure-Python capstone budget simulator to compute cumulative memory reduction, end-to-end speedup, and SLA compliance across Distillation + INT8 + ONNX fusion:

```python
teacher_params = 120_000_000
teacher_bytes = 4
teacher_latency_ms = 42.0

student_params = 15_000_000
quant_bytes = 1
student_fp32_ms = teacher_latency_ms * (student_params / teacher_params) * 1.4
student_int8_onnx_ms = student_fp32_ms / 2.2  # ONNX Runtime fusion + INT8 VNNI speedup

teacher_mb = (teacher_params * teacher_bytes) / 1e6
student_mb = (student_params * quant_bytes) / 1e6
total_speedup = teacher_latency_ms / student_int8_onnx_ms

print(f"Teacher (FP32):       {teacher_mb:6.1f} MB | Latency={teacher_latency_ms:5.2f} ms")
print(f"Student (Dist+INT8):  {student_mb:6.1f} MB | Latency={student_int8_onnx_ms:5.2f} ms")
print(f"Memory Reduction:     {teacher_mb / student_mb:5.1f}x")
print(f"End-to-End Speedup:   {total_speedup:5.1f}x (SLA <= 5.0 ms: {student_int8_onnx_ms <= 5.0})")
```

---

### Quick-Fire Interview Checks

> [!interview]
> **Why does calling `ort_session.run()` directly inside an `async def` FastAPI route destroy P99 latency even though ONNX Runtime releases the GIL?**  
> Although C++ `session.run()` releases the GIL, a synchronous call inside an `async def` coroutine blocks the single-threaded AsyncIO event loop until inference finishes. No other HTTP requests, health checks, or responses can be processed during that window. Offloading with `await asyncio.to_thread(session.run, ...)` lets the event loop multiplex concurrently.

> [!interview]
> **How do you eliminate 100ms+ cold-start P99 spikes right after a Kubernetes pod scales up?**  
> Execute 5–10 synthetic warmup passes covering representative batch sizes inside the FastAPI `lifespan` startup hook *before* the `/ready` readiness probe returns `200 OK`, ensuring ONNX Runtime thread pools, memory arenas, and JIT caches are initialized before live traffic arrives.

> [!interview]
> **What is differential parity fuzzing, and why is it essential after combining distillation, INT8 quantization, and ONNX export?**  
> Distillation changes model behavior, and quantization can introduce additional numerical differences. Test the teacher and student against held-out labels, then compare FP32 and INT8 ONNX outputs on normal and edge-case inputs. Set agreement and drift tolerances for the task using validation data.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Capstone Quantized ONNX Service Quiz](/practice/quiz/nn06-08-capstone-quantized-onnx-service/).

<details>
<summary><strong>1. Why are Knowledge Distillation, INT8 Quantization, and ONNX Graph Fusion multiplicative rather than redundant?</strong></summary>

Distillation shrinks the parameter/FLOP topology, INT8 shrinks byte width and unlocks integer vector instructions, and ONNX fusion eliminates kernel launch and memory round-trip overhead—each targets a different bottleneck.
</details>

<details>
<summary><strong>2. What happens if a FastAPI `async def predict()` endpoint calls `session.run()` without `asyncio.to_thread`?</strong></summary>

The AsyncIO event loop blocks for the entire duration of each C++ inference call, serializing all concurrent requests and stalling health/readiness probes.
</details>

<details>
<summary><strong>3. Why should synthetic warmup runs execute before the Kubernetes `/ready` probe returns `200 OK`?</strong></summary>

First-run memory arena allocations, thread-pool creation, and kernel selection in ONNX Runtime/TensorRT add large one-time latency spikes that would otherwise hit live user requests.
</details>

<details>
<summary><strong>4. In an end-to-end compression audit, which three metrics should be tracked at every stage?</strong></summary>

**Parameter/FLOP reduction**, **model memory/disk footprint (MB)**, and **end-to-end P50/P99 latency & task accuracy parity** against the original teacher.
</details>

<details>
<summary><strong>5. Why is `ort.SessionOptions()` `intra_op_num_threads` tuned carefully when running multiple worker threads via `asyncio.to_thread`?</strong></summary>

If $W$ worker threads each spawn $N_{\text{cores}}$ OpenMP/ORT threads, $W \times N_{\text{cores}}$ threads oversubscribe CPU cores, causing severe context-switching and cache thrashing.
</details>

<details>
<summary><strong>6. True or False: Single-threaded sequential benchmarking of `session.run()` is sufficient to guarantee P99 latency compliance under 5,000 QPS production traffic.</strong></summary>

False: single-threaded loops miss queueing delays ($\rho$), AsyncIO event-loop contention, thread-pool saturation, and memory allocator fragmentation under concurrency.
</details>

## Summary

- **Measured Pipeline:** Distillation, INT8 quantization, and ONNX Runtime graph optimization can reduce model cost; the size and latency gains depend on the model, operators, hardware, and request path.
- **Serving:** This async route offloads `session.run()` with `await asyncio.to_thread(...)`. A synchronous FastAPI route is another option; tune worker count and ONNX Runtime threads under load.
- **Warmup & Parity Gates:** Warm the runtime before `/ready` passes. Check teacher and student accuracy on labels, then compare FP32 and INT8 ONNX outputs for numerical drift and non-finite values.
- **Concurrency-First Verification:** Validate P99 latency under realistic concurrent load, not just isolated single-request microbenchmarks.

## References

- [ONNX Runtime: quantize ONNX models](https://onnxruntime.ai/docs/performance/model-optimizations/quantization.html) — dynamic versus static quantization, preprocessing, and accuracy debugging.
- [ONNX Runtime: graph optimizations](https://onnxruntime.ai/docs/performance/graph-optimizations.html) — supported graph rewrites and execution-provider limits.
- [FastAPI: concurrency and `async`/`await`](https://fastapi.tiangolo.com/async/) — synchronous path operations run in a thread pool.

---

This module is part of [Track 06: Neural Network Performance & Deployment](../README.md).
