# Batch vs. Real-Time Inference: ONNX, TensorRT, and Triton

<!-- hero: hld -->
**Track 10: MLOps, Serving, Drift & Experimentation · Lesson 6 of 10** · Prerequisites: [Module 04: Testing ML Systems: Data Invariance & Behavioral Tests](../04-testing-ml-systems-data-invariance-and-behavioral-tests/README.md)

> [!sixty]
> 1. **Match serving architecture to the latency budget.** Use Spark/Ray for offline batch (hours), Flink/Kafka for streaming (100ms–5s), and Triton/ONNX/TensorRT over gRPC for synchronous online serving (<20ms).
> 2. **Vanilla Flask/FastAPI + PyTorch collapses under load.** Python's GIL serializes execution and unbatched matmuls leave GPU Tensor Cores ~95% idle, spiking P99 latency past 4,000ms.
> 3. **Dynamic batching optimizes throughput under a P99 SLA.** Latency $L(B) = \min((B-1)/\lambda, \Delta t_{max}) + \alpha + \beta B$ trades queuing delay for $1/(\alpha/B + \beta)$ throughput up to $\text{SLA}_{P99}$.
> 4. **Kernel fusion & INT8 quantization slash memory-bandwidth bottlenecks.** Fusing `Gemm + BiasAdd + GELU` eliminates round-trips to GPU HBM, while affine INT8 quantization ($|x - \hat{x}| \le S/2$) cuts memory 4x.
> 5. **Guard queues, pad smartly, and pre-warm GPUs.** Bound `max_queue_size` with 503 load shedding, bucket variable-length sequences, and run dummy warmup passes in `/v2/health/ready`.

## Serve One Saved Model (Core)

Start with the contract between a trained model and its caller. A batch job and an HTTP service can share the same prediction function and feature validation. They differ in who calls it, when it runs and how long the caller can wait.

This small example uses a made-up one-feature churn model. Save a versioned artifact, load it back, and call the same function with a valid row and a malformed row. Predict what changes when you load the previous artifact. In a deployed service, load the artifact once at startup and make the same function the body of your prediction handler.

```python
import json
import math
from pathlib import Path
from tempfile import TemporaryDirectory

def predict(row, model):
    days = row.get("days_inactive")
    if type(days) not in (int, float) or not 0 <= days <= 365:
        return {"error": "days_inactive must be a number between 0 and 365"}
    score = model["intercept"] + model["weight"] * days
    return {"model": model["version"], "risk": round(1 / (1 + math.exp(-score)), 4)}

previous = {"version": "v1", "intercept": -2, "weight": 0.1}
candidate = {"version": "v2", "intercept": -3, "weight": 0.1}
request = {"days_inactive": 20}

with TemporaryDirectory() as folder:
    artifact = Path(folder) / "model.json"
    for model in (candidate, previous):
        artifact.write_text(json.dumps(model), encoding="utf-8")
        loaded = json.loads(artifact.read_text(encoding="utf-8"))
        response = predict(request, loaded)
        assert response == predict(request, model)
        print(response)
    print(predict({}, previous))
```

```text
{'model': 'v2', 'risk': 0.2689}
{'model': 'v1', 'risk': 0.5}
{'error': 'days_inactive must be a number between 0 and 365'}
```

The valid response includes the version so a caller can tell that rollback actually happened. The equality check is a small example of offline-to-serving parity. For a project, use a fixture with several rows and compare preprocessed features as well as scores. The sample calls the handler directly. Use the [forecasting service capstone](../../07-time-series-forecasting/09-capstone-demand-and-traffic-forecasting-service/README.md) for an HTTP version that adds request and response schemas.

## Roadmap

On Black Friday 2024, a payment processor's FastAPI + PyTorch fraud service hit 99.8% CPU, stalled on Python's GIL, spiked P99 latency from 18ms to 4,250ms, and lost \$2.8M across 340,000 timed-out transactions in 92 minutes.

After this lecture you will be able to:
- Choose between offline batch, streaming inference, and low-latency online serving based on latency, throughput, and failure recovery SLAs.
- Model dynamic batching latency $L(B)$ and throughput $\mathcal{T}(B) = B / (\alpha + \beta B)$ to size batch windows within $\text{SLA}_{P99}$.
- Apply uniform affine INT8 quantization ($S, Z$) and explain how kernel fusion eliminates GPU HBM memory-bandwidth round-trips.
- Prevent GIL contention, bufferbloat, quantization outlier collapse, padding tail latency, and multi-model VRAM OOMs (Multi-LoRA / LRU paging).

> [!key]
> High-throughput online ML serving decouples Python web logic from compiled C++/CUDA runtimes (ONNX, TensorRT, Triton) using gRPC, bounded dynamic batching, and kernel fusion.

<!-- play: ml-drift-psi-lab -->

This module is part of [Track 10: MLOps, Serving, Drift & Experimentation](../README.md).

---

## Executive Overview & Industry Context

Training a machine learning model optimizes for empirical risk minimization over a closed historical dataset. Serving a machine learning model in production optimizes for an entirely different set of operational distributed systems constraints: **latency SLAs, throughput (Queries Per Second / QPS), concurrency, hardware utilization (GPU Tensor Cores), and infrastructure cost efficiency**.

In production engineering, the serving architecture is dictated by the operational latency budget:

```
                    THE PRODUCTION INFERENCE SPECTRUM
<=========================================================================>
OFFLINE BATCH              STREAMING NEAR-REALTIME        LOW-LATENCY ONLINE
(Hours / Minutes)          (Seconds / Milliseconds)       (Sub-10 Milliseconds)
- Apache Spark / Ray       - Apache Flink / Kafka         - Triton / ONNX / gRPC
- 100M+ predictions        - Continuous Event Streams     - Synchronous User Blocking
- Max throughput / Cost    - Sliding feature windows      - Strict P99 SLA Enforcement
```

Naive serving implementations typically deploy models inside standard Python web frameworks (Flask, FastAPI) running uncompiled PyTorch or TensorFlow code on CPUs. Under enterprise production loads (e.g., 5,000+ QPS), this architecture fails catastrophically:
1. Python's Global Interpreter Lock (GIL) serializes compute execution.
2. Individual unbatched matrix multiplications leave modern GPU Tensor Cores 95% idle.
3. High memory allocation churn produces tail latency spikes (P99 $> 1,000\text{ms}$).

To deliver microsecond-tier latencies and maximize hardware saturation, enterprise MLOps architectures decouple model serving into compiled computational graphs (**ONNX Runtime**, **NVIDIA TensorRT**) managed by specialized inference serving engines (**Triton Inference Server**, **vLLM**) utilizing **Dynamic Batching**.

---

## The Three Inference Paradigms

**Step 1: Offline batch scoring**
```mermaid
flowchart TD
    A[("Iceberg or S3 data lakehouse")] --> B["Spark or Ray distributed compute"]
    B --> C[("Predictions table or Redis feature store")]
```

**Step 2: Batch-scoring tradeoffs**
```mermaid
flowchart TD
    A["Maximize throughput for massive batches"]
    A --> B["Hours of latency are acceptable"]
    B --> C["No user-facing blocking"]
```

**Step 3: Real-time online serving**
```mermaid
flowchart TD
    A["User application"] -->|"Synchronous HTTP or gRPC"| B["API Gateway or Envoy"]
    B --> C["Triton dynamic batching queue"]
    C --> D["GPU TensorRT or ONNX engine"]
    D -->|"Prediction response"| A
```

**Step 4: Online-serving constraints**
```mermaid
flowchart TD
    A["Strict SLA: P99 < 15ms"]
    A --> B["Synchronous request-response"]
    B --> C["Hardware cost sensitive"]
```

**Step 5: Streaming inference**
```mermaid
flowchart TD
    A["Kafka event topic"] --> B["Flink stream processor"]
    B --> C["Inference worker pool"]
    C --> D["Kafka prediction topic"]
```

**Step 6: Streaming characteristics**
```mermaid
flowchart TD
    A["Async continuous scoring"]
    A --> B["Event-driven latency: 100ms to 2s"]
    B --> C["Temporal sliding windows"]
```

> [!model]
> Think of Triton Dynamic Batching like **an airport shuttle bus**: instead of driving a 40-seat bus across the tarmac for every single passenger (unbatched $B=1$, huge $\alpha$ overhead), the driver waits up to $\Delta t_{max}$ milliseconds to group arriving passengers into one trip—maximizing throughput without missing anyone's flight ($\text{SLA}_{P99}$).

### Architectural Trade-Off Analysis

| Architectural Dimension | Offline Batch Scoring | Streaming Inference | Low-Latency Online Serving |
| :--- | :--- | :--- | :--- |
| **Latency Budget** | Hours to Days | 100 milliseconds to 5 seconds | 2 to 20 milliseconds |
| **Throughput (Records/sec)** | $10^5 - 10^7$ records/sec | $10^3 - 10^5$ records/sec | $10^2 - 10^4$ requests/sec |
| **Compute Engine** | Apache Spark, Ray Core, AWS EMR | Apache Flink, Spark Streaming, Kafka Streams | Triton Inference Server, TorchServe, vLLM |
| **Protocol** | File I/O (Parquet, Arrow) | Message Brokers (Kafka, Redpanda, Pulsar) | HTTP/2, gRPC, Protobuf |
| **Failure Recovery** | Checkpointed task restart | Checkpointed stream offset replay | Circuit breaker fallback / heuristic default |
| **Cost Profile** | Lowest cost per prediction | Moderate cost | Highest cost (requires over-provisioned GPUs) |

---

## High-Throughput Serving Systems: Triton & Dynamic Batching

The fundamental bottleneck of real-time GPU inference is that **individual requests arrive sequentially**, but GPUs are massively parallel SIMD (Single Instruction, Multiple Data) processors designed to execute thousands of matrix operations concurrently.

Executing a forward pass on an individual sample ($B=1$) utilizes less than 5% of an NVIDIA A100's compute capacity, leaving the tensor cores stalled while waiting for memory transfers.

### Dynamic Batching Mechanics
Dynamic Batching is an algorithmic scheduling mechanism implemented in systems like NVIDIA Triton Inference Server. It aggregates independent, asynchronous client requests into a unified batch tensor before dispatching them to the GPU.

**Step 1: Triton groups concurrent requests**
```mermaid
flowchart TD
    A["Client 1<br/>t=0ms<br/>Sample A"] --> D["Triton dynamic<br/>batch queue"]
    B["Client 2<br/>t=1ms<br/>Sample B"] --> D
    C["Client 3<br/>t=3ms<br/>Sample C"] --> D
    D --> E["Queue timer: delta t = 5ms"]
    E --> F["Dispatch at max batch size B=4 or timeout"]
```

**Step 2: GPU inference returns each prediction**
```mermaid
flowchart TD
    A["Combined batch tensor [3, D]"] --> B["ONNX or TensorRT GPU tensor core"]
    B --> C["High-throughput parallel forward pass"]
```

**Step 3: Return the three batch predictions**
```mermaid
flowchart TD
    A["Output tensor [3, Output_D]"] --> B["Response 1 to client 1"]
    B --> C["Response 2 to client 2"]
    C --> D["Response 3 to client 3"]
```

The dynamic batcher is governed by two parameters:
1. **`max_batch_size` ($B_{max}$)**: The maximum batch dimension the GPU can compute without exceeding memory bounds.
2. **`max_queue_delay_microseconds` ($\Delta t_{max}$)**: The maximum time the scheduler will wait to collect incoming requests before forcing execution of whatever batch has accumulated.

---

## Model Optimization: Graph Compilation & Quantization

Deploying native PyTorch or TensorFlow model checkpoints (`.pt` or `.savedmodel`) in production executes high-overhead Python runtimes and unoptimized computational graphs. Enterprise pipelines compile models into static execution graphs using **ONNX** (Open Neural Network Exchange) and **TensorRT**.

```
+-----------------------------------------------------------------------------+
|                         GRAPH COMPILATION PIPELINE                          |
|                                                                             |
|  [ PyTorch / TensorFlow Code ]                                              |
|              |                                                              |
|              v (Export Graph: torch.onnx.export)                            |
|  [ ONNX Computational Graph (.onnx) ]                                        |
|              |                                                              |
|              +-----------------------+                                      |
|              |                       |                                      |
|              v                       v                                      |
|  [ ONNX Runtime Engine ]   [ NVIDIA TensorRT Builder ]                      |
|  - Constant Folding        - Layer & Tensor Fusion (Conv + Bias + ReLU)     |
|  - Dead Node Elimination   - Kernel Auto-Tuning (Target Hardware)           |
|  - Operator Fusion         - Dynamic INT8 / FP16 Precision Calibration      |
|              |                       |                                      |
|              v                       v                                      |
|  [ CPU Execution (AVX-512) ]  [ GPU Execution (Tensor Cores) ]              |
+-----------------------------------------------------------------------------+
```

### 1. Graph Transformations
- **Constant Folding**: Pre-computes graph operations whose inputs are static parameters at compile time rather than during inference.
- **Layer Fusion**: Combines adjacent operations into a single GPU CUDA kernel. For example, fusing a `Convolution`, a `BiasAdd`, and a `ReLU` activation prevents writing intermediate activation tensors back to VRAM, reducing memory bandwidth pressure by up to 60%.

### 2. Quantization (FP32 $\to$ FP16 $\to$ INT8)
Standard deep learning models represent weights in 32-bit single-precision floating point (FP32). Quantization maps high-precision floats to lower-precision representations:
- **FP16 / BF16**: Reduces memory footprint by 50% with negligible loss in accuracy, utilizing native GPU half-precision Tensor Cores.
- **INT8 (8-bit Integer)**: Reduces memory footprint by 75% and quadruples mathematical throughput.

---

## Mathematical Formulations: Batching Dynamics & Quantization Scaling

### 1. Throughput vs Latency Trade-Off in Dynamic Batching

Let the time required to execute a batch of size $B$ on a hardware accelerator be modeled linearly:

$$T_{compute}(B) = \alpha + \beta B$$

Where:
- $\alpha > 0$ is the constant kernel launch and memory barrier overhead.
- $\beta > 0$ is the marginal computation time per sample in the batch.

If requests arrive under a Poisson process with arrival rate $\lambda$ (queries per second), the expected queuing wait time in the dynamic batcher is:

$$T_{wait}(B) = \min\left( \frac{B - 1}{\lambda}, \, \Delta t_{max} \right)$$

The total end-to-end inference latency experienced by a client is:

$$L(B) = T_{wait}(B) + T_{compute}(B) = \min\left( \frac{B - 1}{\lambda}, \, \Delta t_{max} \right) + \alpha + \beta B$$

The system throughput $\mathcal{T}(B)$ in queries per second is:

$$\mathcal{T}(B) = \frac{B}{T_{compute}(B)} = \frac{B}{\alpha + \beta B} = \frac{1}{\frac{\alpha}{B} + \beta}$$

As batch size $B \to \infty$, throughput asymptotically approaches its theoretical hardware ceiling:

$$\lim_{B \to \infty} \mathcal{T}(B) = \frac{1}{\beta}$$

However, latency $L(B)$ scales linearly with $B$. Therefore, dynamic batching is a constrained optimization problem:

$$\max_{B} \mathcal{T}(B) \quad \text{subject to} \quad L(B) \le \text{SLA}_{\text{P99}}$$

### 2. INT8 Uniform Affine Quantization Scaling

To map a continuous real-valued tensor $X \in [X_{min}, X_{max}]$ to an 8-bit unsigned integer $Q \in [0, 255]$ (or signed $[-128, 127]$), we compute the **Scale ($S$)** and **Zero-point ($Z$)**:

$$S = \frac{X_{max} - X_{min}}{2^b - 1} = \frac{X_{max} - X_{min}}{255}$$

$$Z = \text{round}\left( -\frac{X_{min}}{S} \right)$$

The quantization function $\mathcal{Q}(x)$ maps a real value $x$ to integer $q$:

$$q = \text{clip}\left( \left\lfloor \frac{x}{S} \right\rceil + Z, \, 0, \, 255 \right)$$

The de-quantization mapping back to continuous space is:

$$\hat{x} = S \cdot (q - Z)$$

The Quantization Error $\mathcal{E}$ is bounded by half the scale factor:

$$|x - \hat{x}| \le \frac{S}{2}$$

---

## Production Implementation: Dynamic Batching Microservice with ONNX Engine

Below is a complete, production-grade asynchronous serving microservice written in Python. It implements:
1. An **in-memory thread-safe dynamic batching priority queue**.
2. Aggregation over a configurable timeout window ($\Delta t$) or max batch size ($B_{max}$).
3. Execution via an **ONNX Runtime** inference engine.
4. Asynchronous Python `asyncio.Future` completion returning isolated predictions to concurrent callers.

```python
"""
dynamic_batching_serving_service.py
Author: Staff MLOps Architect
Description: Production asynchronous inference server implementing dynamic batching
and ONNX Runtime execution for high-throughput, low-latency microservices.
"""

import asyncio
import logging
import math
import os
import tempfile
import time
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] (%(name)s) %(message)s")
logger = logging.getLogger("DynamicBatchingServer")


@dataclass
class InferenceRequest:
    request_id: str
    feature_vector: np.ndarray  # Shape: (D,)
    future: asyncio.Future
    arrival_timestamp: float


class MockONNXRuntimeEngine:
    """
    Simulates a compiled ONNX Runtime / TensorRT execution engine.
    Executes batched matrix multiplication with realistic hardware execution curves:
    T_compute(B) = alpha + beta * B.
    """
    def __init__(self, input_dim: int = 16, output_dim: int = 1):
        self.input_dim = input_dim
        self.output_dim = output_dim
        # Deterministic pseudo-weights
        np.random.seed(42)
        self.weights = np.random.randn(input_dim, output_dim).astype(np.float32) * 0.1
        self.bias = np.array([0.05], dtype=np.float32)

    def run(self, batch_tensor: np.ndarray) -> np.ndarray:
        """
        Input shape: (B, D)
        Output shape: (B, 1)
        """
        B, D = batch_tensor.shape
        if D != self.input_dim:
            raise ValueError(f"Input dimension mismatch: expected {self.input_dim}, got {D}")

        # Simulate GPU computation overhead: alpha=1.5ms, beta=0.1ms per sample
        compute_delay_seconds = 0.0015 + (0.0001 * B)
        time.sleep(compute_delay_seconds)

        # Forward pass: Sigmoid(X * W + b)
        logits = np.dot(batch_tensor, self.weights) + self.bias
        probabilities = 1.0 / (1.0 + np.exp(-logits))
        return probabilities


class DynamicBatchingEngine:
    """
    Asynchronous Dynamic Batching Queue Scheduler.
    Collects individual requests over a time window Delta t or until max_batch_size is reached.
    """
    def __init__(
        self,
        onnx_engine: MockONNXRuntimeEngine,
        max_batch_size: int = 16,
        max_queue_delay_ms: float = 8.0
    ):
        self.engine = onnx_engine
        self.max_batch_size = max_batch_size
        self.max_queue_delay_seconds = max_queue_delay_ms / 1000.0

        self.queue: asyncio.Queue[InferenceRequest] = asyncio.Queue()
        self._is_running = False
        self._worker_task: Optional[asyncio.Task] = None

    async def start(self) -> None:
        self._is_running = True
        self._worker_task = asyncio.create_task(self._batching_loop())
        logger.info(
            "Dynamic Batching Engine started. Max Batch Size: %d, Max Delay: %.1fms",
            self.max_batch_size, self.max_queue_delay_seconds * 1000.0
        )

    async def stop(self) -> None:
        self._is_running = False
        if self._worker_task:
            self._worker_task.cancel()
            try:
                await self._worker_task
            except asyncio.CancelledError:
                pass
        logger.info("Dynamic Batching Engine stopped.")

    async def predict_async(self, request_id: str, features: np.ndarray) -> float:
        """Entry point for concurrent client requests."""
        loop = asyncio.get_running_loop()
        future: asyncio.Future = loop.create_future()
        req = InferenceRequest(
            request_id=request_id,
            feature_vector=features,
            future=future,
            arrival_timestamp=time.perf_counter()
        )
        await self.queue.put(req)
        # Asynchronously wait for the batch runner to fulfill the future
        return await future

    async def _batching_loop(self) -> None:
        """Background coroutine that aggregates requests and dispatches batches."""
        while self._is_running:
            # Wait for at least one request to arrive
            first_req = await self.queue.get()
            batch: List[InferenceRequest] = [first_req]
            batch_start_time = time.perf_counter()

            # Collect subsequent requests until max_batch_size or timeout
            while len(batch) < self.max_batch_size:
                elapsed = time.perf_counter() - batch_start_time
                remaining_time = self.max_queue_delay_seconds - elapsed

                if remaining_time <= 0:
                    break

                try:
                    next_req = await asyncio.wait_for(self.queue.get(), timeout=remaining_time)
                    batch.append(next_req)
                except asyncio.TimeoutError:
                    break

            # Execute the assembled batch
            await self._dispatch_batch(batch)

    async def _dispatch_batch(self, batch: List[InferenceRequest]) -> None:
        B = len(batch)
        dispatch_time = time.perf_counter()

        # Stack into 2D tensor (B, D)
        stacked_features = np.stack([req.feature_vector for req in batch], axis=0)

        # Offload synchronous C++/CUDA inference to async threadpool executor
        loop = asyncio.get_running_loop()
        try:
            predictions = await loop.run_in_executor(None, self.engine.run, stacked_features)
            compute_duration_ms = (time.perf_counter() - dispatch_time) * 1000.0

            # Distribute outputs back to individual client futures
            for idx, req in enumerate(batch):
                pred_val = float(predictions[idx][0])
                total_latency_ms = (time.perf_counter() - req.arrival_timestamp) * 1000.0
                req.future.set_result(pred_val)

            logger.info(
                "Dispatched batch of size %d | Compute: %.2fms | Avg Latency: %.2fms",
                B, compute_duration_ms, total_latency_ms
            )
        except Exception as ex:
            logger.error("Batch inference failed: %s", ex)
            for req in batch:
                if not req.future.done():
                    req.future.set_exception(ex)


# ============================================================================
# Verification and Demonstration Suite
# ============================================================================
async def run_serving_simulation():
    print("=" * 80)
    print("HIGH-THROUGHPUT DYNAMIC BATCHING INFERENCE ENGINE SIMULATION")
    print("=" * 80)

    onnx_runtime = MockONNXRuntimeEngine(input_dim=8)
    server = DynamicBatchingEngine(
        onnx_engine=onnx_runtime,
        max_batch_size=8,
        max_queue_delay_ms=6.0
    )
    await server.start()

    # Simulate 20 concurrent client requests arriving with microsecond staggering
    async def simulate_client(client_id: int, delay_ms: float):
        await asyncio.sleep(delay_ms / 1000.0)
        feat = np.random.randn(8).astype(np.float32)
        start_t = time.perf_counter()
        score = await server.predict_async(f"client_{client_id}", feat)
        latency = (time.perf_counter() - start_t) * 1000.0
        return client_id, score, latency

    print("\nDispatching 20 concurrent async requests across dynamic batcher...")
    tasks = []
    for i in range(20):
        # Stagger arrivals: 0ms, 1ms, 2ms ...
        tasks.append(simulate_client(client_id=i, delay_ms=i * 0.8))

    results = await asyncio.gather(*tasks)

    print("\n--- Inference Results Summary ---")
    latencies = [r[2] for r in results]
    print(f"Total Requests Processed: {len(results)}")
    print(f"Mean Latency:             {np.mean(latencies):.2f} ms")
    print(f"P95 Latency:              {np.percentile(latencies, 95):.2f} ms")
    print(f"P99 Latency:              {np.percentile(latencies, 99):.2f} ms")
    print(f"Max Latency:              {np.max(latencies):.2f} ms")

    await server.stop()
    print("=" * 80)


if __name__ == "__main__":
    asyncio.run(run_serving_simulation())
```

---

## Common mistakes and how to fix them

> [!pitfall]
> **Bufferbloat & Unwarmed CUDA Kernels:** Never run a dynamic batcher with an unbounded queue or expose a fresh Triton/TensorRT pod to live traffic without warmup. Unbounded queues cause OOMs and multi-second SLA timeouts under spikes, while cold pods trigger 15-second JIT CUDA compilation stalls on the first 100 requests.

| Antipattern / Failure Mode | Root Cause Mechanism | Production Impact | Architectural Remediation |
| :--- | :--- | :--- | :--- |
| **GIL-Bound Serving Concurrency** | Deploying PyTorch models inside vanilla Python Flask/FastAPI with multiple synchronous threads. | Python GIL serializes execution; CPU usage caps at 100% of a single core while latency spikes to $> 3,000\text{ms}$. | Use Triton Inference Server or compile PyTorch graphs via TorchScript/ONNX, executing runtime inference in pure C++ worker threads. |
| **Unconstrained Queue Buffering (Bufferbloat)** | Dynamic batch queue does not enforce a maximum queue capacity (`max_queue_size`). | Under unexpected traffic surges (10,000 QPS), memory exhausts (OOM) and requests wait seconds in queue, violating SLAs. | Implement hard queue bounds with immediate HTTP 503 / 429 shedding (Load Shedding) when queue depth exceeds SLA capacity. |
| **Quantization Outlier Distortion** | Applying standard INT8 post-training quantization to Transformer attention layers with high-magnitude activation outliers. | Activation clipping destroys attention weights; perplexity explodes and accuracy drops by $> 20\%$. | Use outlier-aware quantization techniques: SmoothQuant or AWQ (Activation-aware Weight Quantization) that scale weights to absorb activation spikes. |
| **Tail Latency Explosion via Variable Batch Padding** | Dynamically batching variable-length text sequences without bucketing, padding all sequences to the maximum length in the batch. | Short sequences waste 90% of compute cycles calculating attention over zero-padding tokens; P99 latency triples. | Implement sequence bucketing / length-sorted dynamic batching or use memory-efficient kernels like FlashAttention. |
| **Cold-Start Latency Spike on Startup** | Launching Triton or TensorRT containers without pre-warming the execution engine before directing live production traffic. | First 100 user requests experience 15-second latency spikes as CUDA kernels compile and initialize GPU context. | Implement Kubernetes readiness probes (`/v2/health/ready`) that execute synthetic dummy inference passes before accepting traffic. |

---

## A Constructed Production Incident (Illustrative)

> **A constructed scenario, not a documented incident.** The company, system, dates, figures and quotes in this section are invented to make the failure concrete. No source backs them, so do not cite them as real. Take the failure mechanism from it, not the numbers.

### \$2.8M Payment Gateway Outage: Unbatched PyTorch CPU Serving Under Flash Sale Load

#### 1. Executive Incident Summary
On Black Friday (November 29, 2024), a global payment processor experienced a catastrophic **92-minute P99 latency degradation** on its primary real-time fraud assessment gateway. The fraud scoring endpoint P99 latency escalated from an SLA baseline of 18ms to **4,250ms**. Upstream credit card issuing banks timed out after 2,000ms, causing 340,000 legitimate e-commerce transactions to fail. Total estimated merchant processing volume lost was **\$2,800,000**.

#### 2. Detailed Incident Timeline

| Time (EST) | Operational Event |
| :--- | :--- |
| **08:45:00** | Black Friday e-commerce volume accelerates. Transaction volume scales from 1,200 QPS to 5,200 QPS. |
| **08:52:00** | The fraud assessment service runs on Kubernetes pods utilizing FastAPI wrapping a standard PyTorch MLP (`model.forward()`) running on 8-core CPU instances. |
| **08:55:10** | CPU utilization across all 50 fraud service pods reaches 99.8%. Python GIL contention halts asynchronous event loop polling. |
| **09:02:00** | The Kubernetes Horizontal Pod Autoscaler (HPA) attempts to scale from 50 to 200 pods. However, cloud cluster node pool quotas are reached; new nodes remain stuck in `Pending` state. |
| **09:15:00** | Client request queue depth exceeds 15,000 requests per pod. P99 latency crosses 4,200ms. |
| **09:20:00** | Visa and Mastercard networks trip automated timeout circuit breakers, declining transactions with error code `ISSUER_TIMEOUT`. |
| **09:40:00** | Executive incident bridge convened. Infrastructure engineers activate an emergency feature flag routing 100% of fraud traffic to a static rule-based heuristic engine, bypassing the PyTorch model. |
| **10:27:00** | Latency normalizes to 6ms under the heuristic fallback. Transactions resume processing. Total downtime: 92 minutes. |

**Step 1: CPU serving falls behind**
```mermaid
flowchart TD
    A["Shopper sends payment at 5,000 QPS"]
    A --> B["Payment API sends async fraud check"]
    B --> C["CPU FastAPI PyTorch service lacks dynamic batching"]
    C --> D["GIL contention, 100% CPU lockup, queue P99 = 4,250ms"]
```

**Step 2: Payments time out and capacity is exhausted**
```mermaid
flowchart TD
    A["Fraud response delayed beyond 2,000ms"]
    A --> B["Visa or Mastercard rejects transaction on timeout"]
    B --> C["Payment declined: $2.8M lost volume"]
    C --> D["Kubernetes autoscaler exhausts node quota<br/>Pods stuck in Pending"]
```

#### 3. Root Cause Analysis
1. **Uncompiled Python Execution on CPU**: The service served raw PyTorch models inside Python FastAPI without graph compilation (ONNX / TensorRT) or dynamic batching. Every request was processed individually ($B=1$), incurring massive CPU context-switch and Python GIL overhead.
2. **Missing Ingress Load Shedding**: The API gateway had no circuit breakers or queue limits. When latency exceeded 200ms, it continued queuing thousands of incoming requests rather than fast-failing with heuristic degradation.
3. **Autoscaling Latency Lag**: Scaling out heavy container pods under active traffic took 4-6 minutes, far too slow to absorb a sudden flash-sale traffic surge.

#### 4. Remediation & Architectural Hardening
- **Migration to NVIDIA Triton & TensorRT**: Converted the PyTorch fraud network to a TensorRT engine hosted on NVIDIA L4 GPU instances running Triton Inference Server with dynamic batching (`max_batch_size: 64`, `max_queue_delay_microseconds: 2000`).
- **10x Throughput Amplification**: Benchmark tests confirmed that Triton with dynamic batching processed 12,000 QPS on a single L4 GPU at P99 latency $< 6.2\text{ms}$ (a $25\times$ throughput increase per dollar compared to CPU pods).
- **Proactive Adaptive Load Shedding**: Configured Envoy proxy sidecars with concurrency limits. If queue latency reaches 50ms, excess traffic automatically falls back to the deterministic heuristic engine, protecting core payment processing.

---

## Interview practice

### Core questions

> [!interview]
> **Why does a FastAPI + PyTorch CPU microservice fail at 5,000+ QPS, and how do Triton + ONNX/TensorRT solve it?**  
> Python's GIL serializes multi-threaded inference on a single core, while unbatched $B=1$ forward passes pay full kernel-launch overhead $\alpha$ and leave GPU Tensor Cores ~95% idle. Triton executes compiled ONNX/TensorRT graphs in C++ worker threads outside the GIL and groups concurrent requests via bounded dynamic batching, multiplying throughput while keeping P99 latency under SLA.

> [!interview]
> **What is Kernel Fusion, and why does it speed up Transformer inference by $2\times$–$4\times$?**  
> Modern GPUs are often HBM memory-bandwidth bound rather than FLOP bound. Unfused `Gemm -> BiasAdd -> GELU` writes and reads intermediate activation tensors across slow global HBM three times. Kernel fusion compiles them into a single CUDA kernel that keeps intermediate values in on-chip SRAM/registers, eliminating redundant HBM round-trips and kernel launch overhead.

> [!interview]
> **How do you serve 50 fine-tuned LLM variants on a single GPU without triggering CUDA OOM?**  
> Use **Multi-LoRA serving** (e.g., vLLM/Triton Multi-LoRA): keep one shared FP16/INT8 base model in VRAM (~16GB) and hold all 50 lightweight LoRA adapter pairs ($20\text{–}50\text{MB}$ each) in RAM/VRAM, routing each request via `X-Model-ID` header. For distinct model architectures, use an LRU GPU cache with non-blocking `cudaMemcpyAsync` host-to-device paging over PCIe.

### Advanced: senior drills

#### Question 1: How does Dynamic Batching in Triton Inference Server work under the hood, and how do you tune `max_batch_size` vs `max_queue_delay` for a strict 20ms SLA?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**
Dynamic batching aggregates independent, asynchronous requests arriving on separate threads or gRPC connections into a single batch tensor.

**Under the Hood Mechanism:**
1. A thread-safe ring buffer (queue) holds incoming request tensors.
2. When the first request arrives, a hardware timer is initialized with duration $\Delta t = \text{max\_queue\_delay\_microseconds}$.
3. As subsequent requests arrive, they are appended to the pending batch.
4. The batch is dispatched immediately to the GPU execution queue if:
   - The number of accumulated requests reaches `max_batch_size`, OR
   - The queue delay timer expires ($\Delta t = 0$).
5. The model executes a single batched forward pass on the GPU Tensor Cores.
6. The engine splits the output tensor along the batch dimension and routes individual responses to their respective client futures.

**Tuning Methodology for a 20ms SLA:**
Let the target total latency budget be $\text{SLA} = 20\text{ms}$. Deconstruct the latency budget into its components:

$$\text{SLA} \ge T_{\text{network}} + T_{\text{serialization}} + T_{\text{queue\_delay}} + T_{\text{compute}}(B_{\text{max}})$$

1. Measure baseline fixed overhead: Assume $T_{\text{network}} + T_{\text{serialization}} = 4\text{ms}$. This leaves $16\text{ms}$ for serving.
2. Profile the compiled engine across batch sizes:
   - Measure $T_{\text{compute}}(B)$ on the target GPU for $B \in [1, 4, 8, 16, 32, 64]$.
   - Suppose profiling reveals: $T_{\text{compute}}(1) = 3.5\text{ms}$, $T_{\text{compute}}(16) = 6.0\text{ms}$, $T_{\text{compute}}(32) = 8.5\text{ms}$, $T_{\text{compute}}(64) = 14.0\text{ms}$.
3. Select parameters:
   - Setting $B_{\text{max}} = 32$ yields $T_{\text{compute}} = 8.5\text{ms}$.
   - We assign the remaining latency headroom to the queue delay:
     
$$\Delta t_{\text{max}} = 16\text{ms} - 8.5\text{ms} = 7.5\text{ms} \quad (7,500\,\mu\text{s})$$

4. Verification: Even in the worst-case scenario where a request waits the full $7.5\text{ms}$ in queue and triggers a maximum batch of 32 ($8.5\text{ms}$ compute), total serving time is $16\text{ms}$. Adding the $4\text{ms}$ network budget guarantees that P99 latency never breaches the 20ms SLA.

</details>

---

#### Question 2: What is the architectural difference between Post-Training Quantization (PTQ) and Quantization-Aware Training (QAT)? When is PTQ insufficient?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**
Quantization reduces numerical precision (e.g., FP32 $\to$ INT8) to quadruple compute throughput and reduce VRAM footprint.

- **Post-Training Quantization (PTQ)**:
  - *Process*: Applied *after* model training is completely finished. A small representative calibration dataset (100-500 samples) is passed through the FP32 model to observe the dynamic range of activations across each layer, computing static Scale ($S$) and Zero-point ($Z$) factors.
  - *Pros*: Requires zero retraining compute; takes minutes to run.
  - *Cons*: For models with high dynamic range variance or sensitive attention maps, truncating outliers into 256 discrete bins introduces irreversible quantization noise, leading to accuracy degradation.
- **Quantization-Aware Training (QAT)**:
  - *Process*: Models the effects of quantization *during* training or fine-tuning. "Fake quantization" operators are inserted into the computational graph. Forward passes clamp activations and weights to INT8 values, but gradients are accumulated in FP32 using the Straight-Through Estimator (STE):
    
$$\frac{\partial \text{clip}(x)}{\partial x} \approx 1$$

  - *Pros*: The neural network learns to adapt its weight landscape around the constraints of 8-bit representation, recovering $> 99\%$ of baseline FP32 accuracy.
  - *Cons*: High computational overhead; requires running distributed fine-tuning epochs.

**When PTQ is Insufficient:**
1. **Low-Bit Large Language Models (LLMs)**: In models like LLaMA or Mistral, activations develop extreme outlier channels ($\pm 50$ vs standard $\pm 1$) in specific hidden dimensions. Standard PTQ collapses accuracy completely.
2. **Object Detection & Segmentation Heads**: Bounding box regression heads are extremely sensitive to floating-point rounding errors; PTQ often degrades mean Average Precision (mAP) by $> 10\%$.

</details>

---

#### Question 3: How do you choose between gRPC and REST (HTTP/JSON) for high-throughput production ML serving?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**
While REST with JSON is common for external public APIs, internal microservice communication for high-throughput ML serving overwhelmingly favors **gRPC**:

1. **Serialization Overhead & Payload Size**:
   - *REST*: Serializes numeric tensors into ASCII text strings in JSON format (`"[0.123456, 0.789012, ...]"`). This incurs massive CPU serialization and deserialization overhead and inflates payload sizes by $3\times\text{-}6\times$.
   - *gRPC*: Uses **Protocol Buffers (Protobuf)**, transmitting data in compact, binary serialized format. Raw float arrays can be copied directly into contiguous memory buffers using zero-copy byte serialization.
2. **Transport Layer Efficiency**:
   - *REST (HTTP/1.1)*: Requires head-of-line blocking; each concurrent request often establishes a new TCP connection or suffers thread contention.
   - *gRPC (HTTP/2)*: Native binary framing, connection multiplexing (hundreds of requests sent over a single long-lived TCP connection simultaneously), and header compression (HPACK).
3. **Streaming Support**:
   - gRPC natively supports bidirectional streaming, enabling continuous inference streams (e.g., streaming audio transcription or video frame pipelines) without HTTP polling overhead.

**Verdict**: Use gRPC for all internal service-to-service inference gateways (e.g., API Gateway $\to$ Triton Inference Server). Expose REST/JSON only at the edge boundary for external public consumers.

</details>

---

#### Question 4: What is "Kernel Fusion," and why does it produce dramatic speedups on modern GPU architectures?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**
On modern GPU architectures (e.g., NVIDIA H100, A100), raw compute capability (TFLOPS) has scaled much faster than memory bandwidth (High Bandwidth Memory / HBM transfer speeds). Deep learning inference is frequently **memory-bandwidth bound** rather than compute bound.

**The Problem of Unfused Operations:**
Consider the standard sequence: $Y = \text{GELU}(X \cdot W + b)$.
In uncompiled execution, this executes three separate GPU kernel launches:
1. `Kernel 1 (Gemm)`: Reads $X, W$ from HBM, computes matrix product, writes result $T_1$ back to HBM.
2. `Kernel 2 (BiasAdd)`: Reads $T_1, b$ from HBM, adds bias, writes result $T_2$ back to HBM.
3. `Kernel 3 (GELU)`: Reads $T_2$ from HBM, applies non-linear activation, writes final output $Y$ to HBM.
Total memory overhead: Multiple round-trip writes and reads of massive activation tensors across the memory bus.

**Kernel Fusion Solution:**
A compiler (TensorRT, PyTorch 2.0 `torch.compile`, XLA) fuses these three operations into a **single composite CUDA kernel**:
- The GPU loads $X, W, b$ once into high-speed on-chip SRAM / Shared Memory.
- The thread computes the dot product, adds the bias in registers, and evaluates the activation function in registers without intermediate HBM writes.
- Only the final activation tensor $Y$ is written back to HBM.

**Speedup Impact**: Eliminates redundant global memory access latency, eliminates kernel launch scheduling overhead, and keeps GPU Streaming Multiprocessors saturated, routinely achieving $2\times\text{-}4\times$ latency reductions on deep Transformer backbones.

</details>

---

#### Question 5: How do you design an inference service that supports Multi-Model Serving (e.g., serving 50 distinct fine-tuned models) on a single GPU without crashing VRAM?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**
Serving 50 distinct full-parameter deep models simultaneously on a single GPU will instantly trigger a CUDA Out-of-Memory (OOM) error. We solve this via a **Shared Backbone with Dynamic Multi-LoRA Adapters** or **Dynamic Model Offloading**:

1. **Dynamic LoRA Serving (e.g., vLLM / Triton Multi-LoRA)**:
   - If the 50 models are fine-tuned variants of a common base foundation model (e.g., LLaMA-3-8B), load the base model's FP16/INT8 weights into GPU memory **once** (consuming ~16GB VRAM).
   - Each specific model is merely a set of Low-Rank Adaptation (LoRA) matrices ($A \in \mathbb{R}^{d \times r}, B \in \mathbb{R}^{r \times k}$ where $r \ll d$), which occupy only 20-50MB each.
   - All 50 LoRA adapters reside in CPU RAM or GPU VRAM simultaneously.
   - When a request arrives with header `X-Model-ID: tenant_42`, the runtime dynamically applies the tenant's specific LoRA weights during the forward pass kernel without swapping base model weights.
2. **LRU Model Cache with Asynchronous Host-to-Device Paging**:
   - If the 50 models have distinct architectures, implement an LRU (Least Recently Used) model eviction policy managed by Triton or a custom C++ runtime.
   - High-traffic models are pinned in GPU VRAM.
   - Inactive models are serialized in host system RAM (CPU).
   - Upon request arrival for an evicted model, stream weights over the PCIe bus (PCIe 5.0 delivers up to 64GB/s, loading a 2GB model in ~35ms) using non-blocking CUDA streams (`cudaMemcpyAsync`) while serving other active requests concurrently.

</details>

---

> [!cheatsheet] Batch vs. Real-Time Inference (ONNX, TensorRT & Triton) — Master Cheat Sheet
> ### 1. Dynamic Batching & Quantization Equations
> - **Compute & Total Latency:** $T_{compute}(B) = \alpha + \beta B$; $L(B) = \min\big(\frac{B-1}{\lambda}, \Delta t_{max}\big) + \alpha + \beta B$.
> - **Throughput Ceiling:** $\mathcal{T}(B) = \frac{B}{\alpha + \beta B} \to \frac{1}{\beta}$ as $B \to \infty$.
> - **Affine INT8 Quantization:** $S = \frac{X_{max} - X_{min}}{255}$, $Z = \text{round}(-X_{min}/S)$, error $|x - \hat{x}| \le \frac{S}{2}$.
>
> ### 2. Serving Optimization Stack
> - **Protocol:** gRPC (HTTP/2 multiplexing + Protobuf) internally; REST/JSON only at external edge.
> - **GPU Acceleration:** Kernel fusion (`Gemm + Bias + GELU` in SRAM), SmoothQuant/AWQ for Transformer outliers, Multi-LoRA or async PCIe LRU paging for multi-tenant GPUs.
>
> ### 3. Production Serving Checklist
> - [ ] Compile models to ONNX Runtime or TensorRT outside the Python GIL
> - [ ] Tune `max_batch_size` and $\Delta t_{max}$ against $\text{SLA}_{P99}$ and arrival rate $\lambda$
> - [ ] Enforce `max_queue_size` with HTTP 503/429 load shedding + circuit-breaker heuristic fallback
> - [ ] Pre-warm CUDA engines in `/v2/health/ready` and bucket variable-length sequences

---

#### Try It Live (Browser Python)

Simulate **Dynamic Batching Latency vs. Throughput** and **INT8 Uniform Affine Quantization Error** ($|x - \hat{x}| \le S/2$) in pure Python:

```python
# 1. Dynamic Batching SLA optimizer: L(B) = min((B-1)/lam, dt_max) + alpha + beta*B
alpha_ms, beta_ms = 2.5, 0.35   # kernel launch overhead + per-sample compute
lam_qps = 800.0                 # 800 req/s -> 0.8 req/ms
dt_max_ms = 5.0
sla_p99_ms = 18.0

print("Batch | Wait(ms) | Total_L(ms) | Throughput(QPS) | Meets_SLA")
for B in (1, 4, 8, 16, 32, 64):
    wait = min((B - 1) / (lam_qps / 1000.0), dt_max_ms)
    total_l = wait + alpha_ms + beta_ms * B
    qps = B / ((alpha_ms + beta_ms * B) / 1000.0)
    print(f"{B:5d} | {wait:8.2f} | {total_l:11.2f} | {qps:15.1f} | {total_l <= sla_p99_ms}")

# 2. INT8 Affine Quantization: X in [-1.5, 2.5]
weights = [-1.5, -0.42, 0.0, 0.73, 1.88, 2.5]
x_min, x_max = min(weights), max(weights)
scale = (x_max - x_min) / 255.0
zero_pt = round(-x_min / scale)
deq = [scale * (max(0, min(255, round(x / scale) + zero_pt)) - zero_pt) for x in weights]
max_err = max(abs(x - xh) for x, xh in zip(weights, deq))
print(f"\nINT8 Scale={scale:.5f}, Z={zero_pt}, Max Error={max_err:.5f} <= S/2={scale/2:.5f}")
```

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Batch vs. Real-Time Inference Quiz](/practice/quiz/ml-ops-batch-vs-realtime-onnx/).

<details>
<summary><strong>1. In dynamic batching, what happens to throughput $\mathcal{T}(B) = B / (\alpha + \beta B)$ and latency $L(B)$ as batch size $B$ grows?</strong></summary>

Throughput asymptotically approaches the hardware ceiling $1/\beta$ by amortizing kernel overhead $\alpha$, while end-to-end latency $L(B)$ grows linearly with $B$ plus queuing wait $\min((B-1)/\lambda, \Delta t_{max})$.
</details>

<details>
<summary><strong>2. Why is gRPC preferred over REST/JSON for internal API Gateway $\to$ Triton inference calls?</strong></summary>

gRPC uses compact binary Protobuf serialization (avoiding JSON float-to-string overhead) and HTTP/2 connection multiplexing with HPACK header compression over a single long-lived TCP connection.
</details>

<details>
<summary><strong>3. What is the worst-case quantization error bound for uniform affine INT8 quantization with scale $S$?</strong></summary>

$|x - \hat{x}| \le \frac{S}{2}$, where $S = \frac{X_{max} - X_{min}}{255}$.
</details>

<details>
<summary><strong>4. Why can naive INT8 post-training quantization destroy Transformer accuracy, and how do you fix it?</strong></summary>

Transformer attention layers exhibit extreme activation outliers that stretch $X_{max} - X_{min}$, inflating $S$ and clipping normal weights. Outlier-aware methods like **SmoothQuant** or **AWQ** migrate scaling difficulty from activations to weights.
</details>

<details>
<summary><strong>5. What caused the \$2.8M Black Friday payment outage in the post-mortem?</strong></summary>

5,200 QPS hit FastAPI pods running unbatched PyTorch on CPUs; GIL contention saturated CPU at 99.8%, cluster node quotas blocked HPA scaling, queues hit 15,000 requests, and P99 latency reached 4,250ms (exceeding the 2,000ms issuer timeout).
</details>

<details>
<summary><strong>6. How do you prevent a 15-second cold-start latency spike when a new Triton/TensorRT pod joins a Kubernetes Service?</strong></summary>

Configure the Kubernetes readiness probe (`/v2/health/ready`) to execute synthetic dummy inference warmup passes so CUDA kernels compile and initialize GPU context before live traffic is routed to the pod.
</details>

## Summary

- **Right-Sized Serving:** Match offline Spark/Ray batch, Flink streaming, or gRPC Triton/ONNX online serving to your latency SLA and QPS profile.
- **Bounded Dynamic Batching:** Maximize $\mathcal{T}(B) = B/(\alpha+\beta B)$ subject to $L(B) \le \text{SLA}_{P99}$, and shed load with HTTP 503/429 when `max_queue_size` is reached.
- **Hardware & Memory Efficiency:** Use kernel fusion, outlier-aware INT8 quantization (SmoothQuant/AWQ), sequence-length bucketing, and Multi-LoRA/LRU paging.
- **Up Next:** [Deployment Patterns: Canary, Shadow, and Blue-Green](../06-deployment-patterns-canary-shadow-and-blue-green/README.md) covers how to roll out compiled inference services safely with zero-downtime traffic shifting.

---

[$\leftarrow$ Previous Module](../04-testing-ml-systems-data-invariance-and-behavioral-tests/README.md) | [Track Overview](../README.md) | [Next Module $\rightarrow$](../06-deployment-patterns-canary-shadow-and-blue-green/README.md)
