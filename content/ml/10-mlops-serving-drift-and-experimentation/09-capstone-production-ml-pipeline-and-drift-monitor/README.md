# Capstone: Production MLOps Deployment and Automated Drift Monitoring Platform

<!-- hero: hld -->
**Track 10: MLOps, Serving, Drift & Experimentation · Lesson 10 of 10** · Prerequisites: [Module 08: Online Experimentation: A/B Testing & Safety Guardrails](../08-online-experimentation-ab-testing-and-guardrails/README.md)

> [!sixty]
> 1. **Decouple synchronous inference from async telemetry.** FastAPI + ONNX Runtime serves Champion responses in <10ms while Shadow mirroring and Parquet lakehouse logging run off the critical path.
> 2. **Size telemetry buffers with Little's Law.** $B_{\text{queue}} \ge \lambda_{\text{peak}} \cdot T_{\text{flush}}$ ($50,000$ records / $12.8\text{MB}$ at $10\text{k}$ QPS, $5\text{s}$ flush)—always use bounded queues with `put_nowait()` and drop-counter alerts, never silent `except QueueFull: pass`.
> 3. **Automated circuit breakers slash MTTR.** In the model $A = \text{MTBF}/(\text{MTBF}+\text{MTTR})$ with an assumed $\text{MTBF} = 720\text{h}$, dropping $\text{MTTR}$ from $4\text{h}$ to $500\text{ms}$ moves availability from $99.45\%$ to $99.99998\%$. That is design arithmetic for one failure class (a degraded model), not a measured SLA.
> 4. **Gate multi-feature drift with Bonferroni + PSI.** Testing $d=20$ features at $\alpha=0.01$ inflates system false alarms to $18.2\%$; require both $p_{\text{KS}} < \alpha/d$ and $\text{PSI}(x_j) \ge 0.20$.
> 5. **Distinguish upstream bugs from organic drift before retraining.** If Pandera integrity contracts fail (nulls, negative prices), **hard-stop retraining** and page Data Engineering; only trigger CT when contracts pass and statistical shift holds.

## Your Assignment (Core)

A team has a trained model and needs proof it can notice and recover from a bad release. Use the single-process simulation in this lesson and keep the model version with every result.

1. Establish a baseline with the current model and verify a known score. In a second run, send an invalid request and an input distribution shift. Write down which signal should respond to each.
2. Run the model and telemetry checks. Confirm that the caller still gets a response when the optional shadow path fails, and define how you would detect missing telemetry.
3. Rehearse a rollback. Restore the previous version and verify its score on the known input. Record who would act, the alarm that authorizes the rollback and how they confirm recovery.

Submit an input fixture, a run log and a rollback checklist. Report actual service claims only for the environment you benchmarked.

**Starter and checker:** [Download the 10-serving-rollback exercise](/downloads/ml/10-serving-rollback.zip). Extract it, complete `starter.py`, and run `python check.py`. The checker covers the exercise invariant; use the assignment above for the full project rubric.

## Roadmap

In October 2024, an autonomous delivery fleet's perception accuracy dropped 31% after a camera firmware update ($\text{PSI} = 0.54$), yet its monitoring dashboard stayed "100% Stable" for 16 hours because an unmonitored 5,000-item telemetry queue silently swallowed 99.4% of logs via `except QueueFull: pass`.

After this lecture you will be able to:
- Architect an end-to-end MLOps platform uniting Pandera schema validation, ONNX Runtime serving, asynchronous shadow mirroring, ring-buffer telemetry, and Parquet lakehouse storage.
- Apply Little's Law ($L = \lambda W$) to size telemetry buffers, enforce backpressure shedding, and prevent event-loop I/O starvation.
- Formulate a Bonferroni-corrected joint drift trigger ($\alpha/d$ + $\text{PSI} \ge 0.20$) and a two-tier diagnostic gate separating upstream data bugs from organic drift.
- Choose between Triton Inference Server (request-level dynamic batching) and vLLM/TensorRT-LLM (continuous iteration-level batching + PagedAttention) for enterprise fleets.

> [!key]
> A self-healing production ML platform isolates <10ms ONNX/Triton inference from async ring-buffered telemetry, verifies data integrity contracts before retraining, and enforces bidirectional circuit-breaker rollbacks.

<!-- play: ml-drift-psi-lab -->

This module is part of [Track 10: MLOps, Serving, Drift & Experimentation](../README.md).

> [!note]
> **Architecture versus demonstration.** The introduction, the diagrams and the tables describe the **intended production architecture**: FastAPI with Pydantic/Pandera contracts, ONNX Runtime or Triton for inference, a ring buffer that writes Parquet through PyArrow to a lakehouse, a drift sentinel in its own Kubernetes deployment, and an Envoy/PagerDuty circuit breaker. The program in this lesson is an **educational, single-process simulation** of that design that runs offline with only NumPy and SciPy (table below).
>
> The statistics (PSI, the KS test, the Bonferroni gate) are the real computations; the serving stack around them is a stand-in. Do not read the demo's numbers as evidence about ONNX, Parquet or FastAPI.

**Which part is which**

| Part | Production architecture | What the code in this lesson actually does |
| :--- | :--- | :--- |
| Inference | ONNX Runtime / Triton executing a compiled model | `CompiledONNXModelEngine` is a NumPy linear layer plus sigmoid with random weights; there is no ONNX file, no `onnxruntime`, no trained model |
| Serving API and contracts | FastAPI, Pydantic / Pandera | A plain `async` method and a frozen dataclass with a `validate()` method; no web server, no Pandera |
| Telemetry storage | Bounded queue, batched **Parquet** via PyArrow | A bounded `asyncio.Queue` flushed to **JSON** files with blocking `open()` calls inside the event loop (the very antipattern the failure-modes table warns about) |
| Drift sentinel | Separate Kubernetes deployment reading the lakehouse | A method on the same object, reading those JSON files from a temporary directory |
| Circuit breaker | Envoy config change acknowledged by a webhook, PagerDuty page | Two boolean flags and a log line |
| Latency, QPS and availability figures | Targets and design arithmetic for a production fleet | Not benchmarked here; the latencies printed by the demo are NumPy on one request, and the queue-sizing and availability numbers in the text are arithmetic, not benchmarks |

---

## Executive Overview & Industry Context

Operating machine learning systems in enterprise production requires orchestrating a cohesive, self-healing ecosystem. Individual components—model serialization, containerized deployment, asynchronous inference serving, streaming telemetry logging, and statistical drift detection—cannot function in isolation. When deployed at scale, these components form a continuous feedback loop governing model reliability, latency SLAs, and operational safety.

```
+-----------------------------------------------------------------------------------------+
|                    END-TO-END PRODUCTION MLOPS PLATFORM ARCHITECTURE                    |
|                                                                                         |
|  [ Ingress Traffic ]                                                                    |
|         |                                                                               |
|         v                                                                               |
|  +-----------------------------------------------------------------------------------+  |
|  | Fast Asynchronous Serving Layer (FastAPI + ONNX Runtime)                          |  |
|  | - Strict Request Schema Validation (Pandera / Pydantic)                           |  |
|  | - Low-Latency Primary Routing (Champion: Sub-10ms P99)                           |  |
|  | - Asynchronous Shadow Mirroring (Challenger: 0% User Exposure)                    |  |
|  +-------------------+---------------------------------------+-----------------------+  |
|                      |                                       |                          |
|         (User Sync Response)                      (Async Telemetry Beacon)              |
|                      v                                       v                          |
|                 [ Client ]                      +-------------------------+             |
|                                                 | Non-Blocking Ring Buffer|             |
|                                                 | Telemetry Queue         |             |
|                                                 +------------+------------+             |
|                                                              |                          |
|                                                    (Buffered Batch Flush)               |
|                                                              v                          |
|                                                 +-------------------------+             |
|                                                 | Parquet Lakehouse Sink  |             |
|                                                 +------------+------------+             |
|                                                              |                          |
|                                                    (Sliding Window Pull)                |
|                                                              v                          |
|  +-----------------------------------------------------------------------------------+  |
|  | Automated Drift Sentinel & Circuit Breaker Engine                                 |  |
|  | - Computes Rolling Population Stability Index (PSI) & KS-Statistics               |  |
|  | - Evaluates Invariance & Boundary Violation Telemetry                             |  |
|  | - Automated Webhook: Trips Canary Circuit Breaker & Triggers CT Pipeline          |  |
|  +-----------------------------------------------------------------------------------+  |
+-----------------------------------------------------------------------------------------+
```

This capstone module synthesizes the theoretical and practical foundations developed throughout Track 10 into a **complete, production-grade MLOps deployment and automated drift monitoring platform**. The architecture combines:
1. Strict schema contracts and compiled ONNX graph execution.
2. An asynchronous serving engine supporting real-time traffic routing and zero-impact shadow deployment.
3. A non-blocking telemetry ingestion queue flushing to a columnar lakehouse sink.
4. A background statistical drift worker calculating PSI and Kolmogorov-Smirnov metrics across sliding hourly windows.
5. An automated circuit-breaker controller that triggers rollbacks and alerts when distribution shift thresholds are breached.

---

## System Architecture & Component Interaction Topology

The platform separates the synchronous, latency-critical inference path from the asynchronous, compute-heavy telemetry and monitoring path.

**Step 1: Serve the champion and mirror the challenger**
```mermaid
flowchart TD
    A["Client or API gateway"] --> B["POST /predict {features: [...] }"]
    B --> C["FastAPI ingress validates Pydantic schema"]
    C --> D["Champion ONNX forward pass under 10ms"]
    D --> E["HTTP 200: prediction 0.88"]
```

**Step 2: Mirror challenger requests asynchronously**
```mermaid
flowchart TD
    A["FastAPI ingress"] -.-> B["Shadow mirror to challenger"]
    B -.-> C["Challenger telemetry record"]
    A -.-> D["Champion telemetry event"]
    C --> E["Async telemetry queue"]
    D --> E
```

**Step 3: Store telemetry and evaluate drift**
```mermaid
flowchart TD
    A["Async telemetry queue"] -->|"Batch flush every 5 seconds"| B["Parquet lakehouse columnar records"]
    B --> C["Drift sentinel queries last N minutes of inference"]
```

**Step 4: Detect drift and trip the circuit breaker**
```mermaid
flowchart TD
    A["Compute vectorized PSI and KS test"] --> B{"Statistical drift?"}
    B -->|"PSI > 0.20"| C["Trip: POST /circuit-breaker/trip"]
```

**Step 5: Apply circuit-breaker actions**
```mermaid
flowchart TD
    A["Circuit breaker controller"] --> B["Neutralize canary or halt shadow"]
    A --> C["Dispatch PagerDuty webhook"]
```

---

## Mathematical Formulations: Queue Dynamics, Reliability, and Drift Thresholds

> [!model]
> Think of the Capstone MLOps Platform like **a modern hospital ICU**: the patient's life-support ventilator (Champion ONNX inference) runs on a dedicated, uninterrupted circuit; bedside telemetry streams into a buffered black-box recorder (ring buffer $\to$ Parquet lakehouse) without slowing the ventilator; and an external monitor (Drift Sentinel) checks both sensor wiring (Pandera contracts) and vital signs (Bonferroni KS + PSI) before triggering an automated emergency switch.

### 1. Telemetry Queue Dynamics via Little's Law

The ingestion layer must absorb traffic spikes without backpressuring the inference service or exhausting host memory. We model the asynchronous telemetry queue using queueing theory.

By **Little's Law**, the average number of pending telemetry items $L$ in a stable queueing system equals the long-term average arrival rate $\lambda$ multiplied by the average time $W$ an item spends in the queue:

$$L = \lambda \cdot W$$

Let:
- $\lambda_{\text{peak}}$ be the peak incoming request velocity (e.g., $10,000$ QPS).
- $T_{\text{flush}}$ be the periodic flush interval of the background lakehouse writer (e.g., $5.0$ seconds).
- $S_{\text{record}}$ be the serialized byte size of an individual inference telemetry payload (e.g., $256$ bytes).

The minimum required queue buffer capacity $B_{\text{queue}}$ to guarantee zero dropped telemetry packets during peak load is:

$$B_{\text{queue}} \ge \lambda_{\text{peak}} \cdot T_{\text{flush}} = 10,000 \cdot 5 = 50,000 \text{ records}$$

The required in-memory buffer footprint $M_{\text{queue}}$ is:

$$M_{\text{queue}} = B_{\text{queue}} \cdot S_{\text{record}} = 50,000 \cdot 256 \text{ bytes} \approx 12.8 \text{ MB}$$

If $T_{\text{flush}}$ increases due to object storage (S3) latency degradation, the queue depth expands. A production system must implement **backpressure shed boundaries** to protect inference memory.

### 2. System Reliability Engineering Metrics

System availability $A$ is formulated through Mean Time Between Failures (MTBF) and Mean Time to Recover (MTTR):

$$A = \frac{\text{MTBF}}{\text{MTBF} + \text{MTTR}}$$

By introducing an automated circuit-breaker controller that detects statistical drift and executes instant canary rollback, the Mean Time to Recover from a degraded model deployment drops from hours to milliseconds:

$$\text{MTTR}_{\text{manual}} \approx 4 \text{ hours} \quad \longrightarrow \quad \text{MTTR}_{\text{automated}} \approx 500 \text{ milliseconds}$$

With an assumed $\text{MTBF} = 720$ h between degraded-model incidents, this reduction raises the *modelled* availability of the ML subsystem with respect to that one failure class (no other outages are counted) from $\frac{720}{720 + 4} \approx 99.45\%$ with manual recovery to:

$$A_{\text{automated}} = \frac{720 \text{ h}}{720 \text{ h} + 0.00014 \text{ h}} \approx 99.99998\%$$

### 3. Joint Multi-Feature Drift Decision Boundary

For a production feature vector $X = [x_1, x_2, \dots, x_d]^T \in \mathbb{R}^d$, testing features independently at significance level $\alpha = 0.01$ inflates the overall false positive alert probability:

$$\alpha_{\text{system}} = 1 - (1 - \alpha)^d$$

For $d = 20$ features, $\alpha_{\text{system}} = 1 - (0.99)^{20} \approx 18.2\%$ (an unacceptably high false alarm rate).

The platform implements a **Bonferroni-corrected Joint Decision Function**:

$$\text{Trigger}(X) = \begin{cases} 
1 & \text{if } \exists j \in \{1, \dots, d\} \text{ s.t. } p_{\text{KS}}(x_j) < \frac{\alpha}{d} \quad \land \quad \text{PSI}(x_j) \ge \tau_{\text{PSI}} \\ 
0 & \text{otherwise} 
\end{cases}$$

Where $\tau_{\text{PSI}} = 0.20$ is the hard practical effect threshold.

---

## Complete Production Implementation: End-to-End MLOps Platform

Below is a complete, production-grade implementation of the unified platform written in pure Python. It integrates:
1. **Model Packaging & ONNX Engine (simulated)**: A NumPy stand-in for a compiled ONNX Runtime engine; in production this is an `onnxruntime.InferenceSession` on an exported graph.
2. **Asynchronous Serving Engine**: Implements schema validation, live Champion routing, and asynchronous Challenger shadow mirroring.
3. **Non-Blocking Telemetry Lakehouse Sink**: A bounded in-memory queue flushing telemetry to a lakehouse partition. The demo writes JSON files; production writes columnar Parquet.
4. **Vectorized Drift Worker**: Background worker computing PSI and KS metrics over rolling telemetry windows.
5. **Automated Circuit Breaker**: Dispatches alerts and halts traffic when drift thresholds are breached.

```python
"""
production_mlops_capstone_platform.py
Author: Staff MLOps Architect
Description: Production-grade unified MLOps deployment and automated drift monitoring platform.
Integrates ONNX inference, async shadow routing, telemetry lakehouse logging,
vectorized PSI/KS drift detection, and automated circuit breaker rollback.

EDUCATIONAL SIMULATION, runs offline with NumPy and SciPy only. Real here: the async
queue and shadow task, the PSI and KS computations, the Bonferroni gate. Simulated:
"ONNX" inference (NumPy sigmoid layer, random weights), "Parquet" (JSON files), schema
contracts (a dataclass instead of Pydantic/Pandera), the circuit breaker (boolean flags).
"""

import asyncio
import json
import logging
import math
import os
import shutil
import tempfile
import time
from dataclasses import asdict, dataclass, field
from enum import Enum
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from scipy import stats

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] (%(name)s) %(message)s"
)
logger = logging.getLogger("MLOpsCapstonePlatform")


# ============================================================================
# Part 1: Schema Contracts & ONNX Model Packaging
# ============================================================================

# SIMULATION: production uses Pydantic request models and Pandera data contracts; this dataclass
# only checks length and finiteness.
@dataclass(frozen=True)
class InferenceRequestPayload:
    user_id: str
    feature_vector: List[float]  # Expected dimension: 4

    def validate(self, expected_dim: int = 4) -> None:
        if len(self.feature_vector) != expected_dim:
            raise ValueError(f"Feature dimension mismatch: expected {expected_dim}, got {len(self.feature_vector)}")
        for val in self.feature_vector:
            if not isinstance(val, (int, float)) or math.isnan(val) or math.isinf(val):
                raise ValueError("Invalid feature value: must be finite numerical float.")


class CompiledONNXModelEngine:
    """
    SIMULATION of a compiled ONNX Runtime / TensorRT execution engine: no ONNX graph is loaded.
    Executes a NumPy forward pass with random weights seeded from hash(model_id)
    (Python salts str hashes per process, so the weights differ between runs).
    In production: onnxruntime.InferenceSession(model_path).run(...).
    """
    def __init__(self, model_id: str, input_dim: int = 4):
        self.model_id = model_id
        self.input_dim = input_dim
        np.random.seed(hash(model_id) % (2**32))
        self.weights = np.random.randn(input_dim, 1).astype(np.float32) * 0.25
        self.bias = np.array([0.10], dtype=np.float32)

    def predict(self, batch_features: np.ndarray) -> np.ndarray:
        """
        Input shape: (B, D)
        Output shape: (B, 1) - Sigmoid Probabilities
        """
        logits = np.dot(batch_features, self.weights) + self.bias
        probabilities = 1.0 / (1.0 + np.exp(-logits))
        return probabilities


# ============================================================================
# Part 2: Asynchronous Telemetry & Lakehouse Storage Engine
# ============================================================================

@dataclass
class TelemetryRecord:
    timestamp: float
    request_id: str
    user_id: str
    model_id: str
    is_shadow: bool
    features: List[float]
    prediction: float
    latency_ms: float
    status_code: int


class TelemetryLakehouseSink:
    """
    Non-blocking telemetry sink collecting inference events in an asynchronous queue
    and periodically flushing them to columnar lakehouse storage partitions.
    """
    def __init__(self, storage_dir: str, flush_interval_seconds: float = 2.0, max_queue_size: int = 10000):
        self.storage_dir = storage_dir
        self.flush_interval = flush_interval_seconds
        self.queue: asyncio.Queue[TelemetryRecord] = asyncio.Queue(maxsize=max_queue_size)
        self.is_running = False
        self._flush_task: Optional[asyncio.Task] = None
        self.partition_counter = 0

        os.makedirs(storage_dir, exist_ok=True)

    async def start(self) -> None:
        self.is_running = True
        self._flush_task = asyncio.create_task(self._periodic_flush_worker())
        logger.info("Telemetry Lakehouse Sink started. Flush interval: %.1fs", self.flush_interval)

    async def stop(self) -> None:
        self.is_running = False
        if self._flush_task:
            self._flush_task.cancel()
            try:
                await self._flush_task
            except asyncio.CancelledError:
                pass
        # Final flush of remaining records
        await self._flush_buffer_to_disk()
        logger.info("Telemetry Lakehouse Sink safely stopped.")

    async def log_event(self, record: TelemetryRecord) -> None:
        try:
            self.queue.put_nowait(record)
        except asyncio.QueueFull:
            logger.error("Telemetry queue full! Dropping event to prevent backpressure on inference.")

    async def _periodic_flush_worker(self) -> None:
        while self.is_running:
            await asyncio.sleep(self.flush_interval)
            await self._flush_buffer_to_disk()

    async def _flush_buffer_to_disk(self) -> None:
        records_to_flush: List[TelemetryRecord] = []
        while not self.queue.empty():
            records_to_flush.append(self.queue.get_nowait())

        if not records_to_flush:
            return

        self.partition_counter += 1
        partition_file = os.path.join(self.storage_dir, f"part_{self.partition_counter:05d}.json")
        serialized_records = [asdict(r) for r in records_to_flush]

        # SIMULATION: in production this is a Parquet write (pyarrow.parquet.write_table), off the
        # event loop (asyncio.to_thread). Here: a plain JSON partition via a blocking open().
        with open(partition_file, "w", encoding="utf-8") as f:
            json.dump(serialized_records, f)

        logger.info(
            "Flushed %d telemetry records to lakehouse partition: %s",
            len(records_to_flush), os.path.basename(partition_file)
        )

    def load_recent_inferences(self, max_records: int = 5000) -> Tuple[np.ndarray, np.ndarray]:
        """
        Reads recent feature vectors and predictions from persisted lakehouse partitions.
        Returns: (features_array [N, D], predictions_array [N])
        """
        all_features: List[List[float]] = []
        all_preds: List[float] = []

        files = sorted([os.path.join(self.storage_dir, f) for f in os.listdir(self.storage_dir) if f.endswith(".json")])
        for fpath in reversed(files):
            with open(fpath, "r", encoding="utf-8") as f:
                records = json.load(f)
            for r in records:
                if not r["is_shadow"]:  # Primary Champion inferences only
                    all_features.append(r["features"])
                    all_preds.append(r["prediction"])
                    if len(all_features) >= max_records:
                        break
            if len(all_features) >= max_records:
                break

        if not all_features:
            return np.empty((0, 4)), np.empty((0,))

        return np.array(all_features, dtype=np.float64), np.array(all_preds, dtype=np.float64)


# ============================================================================
# Part 3: Vectorized Drift Sentinel & Automated Circuit Breaker
# ============================================================================

class AutomatedCircuitBreaker:
    """
    Controls dynamic routing flags and triggers canary rollbacks upon drift alerts.
    """
    def __init__(self):
        self.is_shadow_enabled = True
        self.is_circuit_open = False
        self.tripped_timestamp: Optional[float] = None
        self.trip_rationale: Optional[str] = None

    def trip_breaker(self, reason: str) -> None:
        self.is_circuit_open = True
        self.is_shadow_enabled = False
        self.tripped_timestamp = time.time()
        self.trip_rationale = reason
        logger.critical(">>> [CIRCUIT BREAKER TRIPPED] %s. Canary / Shadow traffic HALTED! <<<", reason)

    def reset(self) -> None:
        self.is_circuit_open = False
        self.is_shadow_enabled = True
        self.tripped_timestamp = None
        self.trip_rationale = None
        logger.info("Circuit breaker manually reset. Normal routing resumed.")


class StatisticalDriftSentinel:
    """
    Vectorized statistical drift detector computing multi-feature PSI and KS-tests.
    """
    def __init__(self, reference_baseline: np.ndarray, circuit_breaker: AutomatedCircuitBreaker, psi_threshold: float = 0.20):
        self.ref_data = reference_baseline  # Shape: (N_ref, D)
        self.circuit_breaker = circuit_breaker
        self.psi_threshold = psi_threshold
        self.epsilon = 1e-4

    def compute_psi_feature(self, ref_feature: np.ndarray, prod_feature: np.ndarray, num_bins: int = 10) -> float:
        percentiles = np.linspace(0, 100, num_bins + 1)
        bin_edges = np.percentile(ref_feature, percentiles)
        bin_edges = np.unique(bin_edges)
        if len(bin_edges) < 2:
            return 0.0

        bin_edges[0] = -np.inf
        bin_edges[-1] = np.inf

        ref_counts, _ = np.histogram(ref_feature, bins=bin_edges)
        prod_counts, _ = np.histogram(prod_feature, bins=bin_edges)

        P = ref_counts / len(ref_feature)
        Q = prod_counts / len(prod_feature)

        P = np.where(P == 0, self.epsilon, P)
        Q = np.where(Q == 0, self.epsilon, Q)

        P /= np.sum(P)
        Q /= np.sum(Q)

        psi = float(np.sum((Q - P) * np.log(Q / P)))
        return psi

    def evaluate_drift(self, prod_features: np.ndarray) -> bool:
        """
        Evaluates drift across all features.
        Returns True if drift detected (tripping circuit breaker).
        """
        N, D = prod_features.shape
        if N < 50:
            logger.info("Insufficient production records for drift analysis (observed %d, min 50 required).", N)
            return False

        logger.info("Executing Statistical Drift Scan across %d production samples (%d features)...", N, D)
        drift_detected = False
        drift_reasons = []

        bonferroni_alpha = 0.01 / D

        for col_idx in range(D):
            ref_col = self.ref_data[:, col_idx]
            prod_col = prod_features[:, col_idx]

            # 1. Compute PSI
            psi_val = self.compute_psi_feature(ref_col, prod_col)

            # 2. Compute KS-Test
            ks_stat, p_val = stats.ks_2samp(ref_col, prod_col)

            logger.info(
                " - Feature %d: PSI = %.4f (Limit: %.2f) | KS p-val = %.6f (Alpha: %.6f)",
                col_idx, psi_val, self.psi_threshold, p_val, bonferroni_alpha
            )

            # Joint assertion: both p-value significant and PSI > threshold
            if psi_val >= self.psi_threshold and p_val < bonferroni_alpha:
                drift_detected = True
                drift_reasons.append(f"Feature {col_idx} breached (PSI={psi_val:.3f}, p={p_val:.2e})")

        if drift_detected:
            rationale = f"Significant Covariate Drift: {', '.join(drift_reasons)}"
            self.circuit_breaker.trip_breaker(rationale)
            return True

        logger.info("All features verified within statistical stability bounds.")
        return False


# ============================================================================
# Part 4: Unified Serving Gateway & Orchestration Engine
# ============================================================================

class UnifiedMLOpsPlatform:
    """
    Unified production platform managing the end-to-end lifecycle:
    Inference Gateway + Shadow Routing + Telemetry Sink + Drift Sentinel.
    """
    def __init__(self, workspace_root: str):
        self.workspace_root = workspace_root
        self.lakehouse_dir = os.path.join(workspace_root, "lakehouse_telemetry")

        # 1. Initialize Models (Champion and Challenger)
        self.champion_engine = CompiledONNXModelEngine(model_id="fraud_xgb_champion_v1", input_dim=4)
        self.challenger_engine = CompiledONNXModelEngine(model_id="fraud_nn_challenger_v2", input_dim=4)

        # 2. Telemetry and Safety Subsystems
        self.telemetry_sink = TelemetryLakehouseSink(storage_dir=self.lakehouse_dir, flush_interval_seconds=1.0)
        self.circuit_breaker = AutomatedCircuitBreaker()

        # 3. Create Golden Reference Distribution (Training Split Baseline: N(10, 2))
        np.random.seed(1337)
        self.golden_baseline = np.random.normal(loc=10.0, scale=2.0, size=(2000, 4))
        self.drift_sentinel = StatisticalDriftSentinel(
            reference_baseline=self.golden_baseline,
            circuit_breaker=self.circuit_breaker,
            psi_threshold=0.20
        )

    async def start(self) -> None:
        await self.telemetry_sink.start()
        logger.info("Unified MLOps Platform initialized and ready for production serving.")

    async def stop(self) -> None:
        await self.telemetry_sink.stop()
        logger.info("Unified MLOps Platform shutdown complete.")

    async def predict_api_endpoint(self, payload_dict: Dict[str, Any]) -> Dict[str, Any]:
        """
        Synchronous REST/gRPC API entrypoint: POST /v1/predict
        """
        start_time = time.perf_counter()
        req_id = f"req_{os.urandom(4).hex()}"

        # 1. Strict Contract Validation
        payload = InferenceRequestPayload(
            user_id=payload_dict.get("user_id", "anon"),
            feature_vector=payload_dict.get("features", [])
        )
        payload.validate(expected_dim=4)

        # Convert to batch array (1, 4)
        feat_array = np.array([payload.feature_vector], dtype=np.float32)

        # 2. Synchronous Primary Serving (Champion)
        champ_prob = float(self.champion_engine.predict(feat_array)[0][0])
        latency_ms = (time.perf_counter() - start_time) * 1000.0

        # 3. Asynchronous Telemetry Push for Champion
        champ_record = TelemetryRecord(
            timestamp=time.time(),
            request_id=req_id,
            user_id=payload.user_id,
            model_id=self.champion_engine.model_id,
            is_shadow=False,
            features=payload.feature_vector,
            prediction=champ_prob,
            latency_ms=latency_ms,
            status_code=200
        )
        await self.telemetry_sink.log_event(champ_record)

        # 4. Asynchronous Shadow Mirroring (Challenger) if enabled
        if self.circuit_breaker.is_shadow_enabled:
            asyncio.create_task(self._execute_shadow_mirror(req_id, payload.user_id, feat_array, payload.feature_vector))

        # 5. Return immediate synchronous response to client
        return {
            "request_id": req_id,
            "model_version": self.champion_engine.model_id,
            "prediction_probability": round(champ_prob, 5),
            "latency_ms": round(latency_ms, 2)
        }

    async def _execute_shadow_mirror(self, req_id: str, user_id: str, feat_array: np.ndarray, raw_features: List[float]) -> None:
        """Asynchronously executes Challenger model without blocking user."""
        start_t = time.perf_counter()
        try:
            chall_prob = float(self.challenger_engine.predict(feat_array)[0][0])
            shadow_latency = (time.perf_counter() - start_t) * 1000.0
            shadow_record = TelemetryRecord(
                timestamp=time.time(),
                request_id=req_id,
                user_id=user_id,
                model_id=self.challenger_engine.model_id,
                is_shadow=True,
                features=raw_features,
                prediction=chall_prob,
                latency_ms=shadow_latency,
                status_code=200
            )
            await self.telemetry_sink.log_event(shadow_record)
        except Exception as ex:
            logger.error("Shadow execution failure: %s", ex)

    def run_drift_scan_job(self) -> bool:
        """Scheduled background worker querying lakehouse and evaluating statistical drift."""
        features, _ = self.telemetry_sink.load_recent_inferences(max_records=1000)
        if len(features) == 0:
            return False
        return self.drift_sentinel.evaluate_drift(features)


# ============================================================================
# Verification and Demonstration Suite
# ============================================================================
async def run_capstone_demonstration():
    temp_dir = tempfile.mkdtemp(prefix="mlops_capstone_demo_")
    try:
        print("=" * 80)
        print("CAPSTONE: FULL PRODUCTION MLOPS PLATFORM & SENTINEL DEMONSTRATION")
        print("=" * 80)

        platform = UnifiedMLOpsPlatform(workspace_root=temp_dir)
        await platform.start()

        # --------------------------------------------------------------------
        # Stage 1: Stream Stable Production Traffic (Matches Golden Baseline)
        # --------------------------------------------------------------------
        print("\n--- 1. Streaming Stable Production Requests (Matching Baseline) ---")
        np.random.seed(101)
        for i in range(100):
            # Normal distribution N(10.0, 2.0)
            sample_features = np.random.normal(loc=10.0, scale=2.0, size=4).tolist()
            payload = {"user_id": f"user_{i}", "features": sample_features}
            resp = await platform.predict_api_endpoint(payload)
            if i % 25 == 0:
                print(f"Request {i}: Status=200, Model={resp['model_version']}, Prob={resp['prediction_probability']}, Latency={resp['latency_ms']}ms")

        # Allow telemetry queue to flush to lakehouse
        await asyncio.sleep(1.5)

        print("\nExecuting Scheduled Background Drift Scan (Clean State)...")
        drift_found = platform.run_drift_scan_job()
        print(f"Drift Scan Result: Drift Detected = {drift_found} | Circuit Open = {platform.circuit_breaker.is_circuit_open}")

        # --------------------------------------------------------------------
        # Stage 2: Simulate Sudden Covariate Shift in Live Ingress Traffic
        # --------------------------------------------------------------------
        print("\n--- 2. Injecting Severe Covariate Shift into Ingress Stream ---")
        print("Feature 0: N(10, 2) -> N(16, 5); Feature 2: N(10, 2) -> N(17.5, 4)...")
        for i in range(100, 250):
            # Severe mean shift on features 0 and 2
            drifted_features = [
                float(np.random.normal(16.0, 5.0)),
                float(np.random.normal(10.0, 2.0)),
                float(np.random.normal(17.5, 4.0)),
                float(np.random.normal(10.0, 2.0))
            ]
            payload = {"user_id": f"user_{i}", "features": drifted_features}
            await platform.predict_api_endpoint(payload)

        # Allow lakehouse partition flush
        await asyncio.sleep(1.5)

        # --------------------------------------------------------------------
        # Stage 3: Sentinel Detects Drift and Trips Circuit Breaker
        # --------------------------------------------------------------------
        print("\n--- 3. Executing Drift Scan on Shifted Telemetry Data ---")
        drift_found = platform.run_drift_scan_job()
        print(f"\nFinal Sentinel Evaluation:")
        print(f" - Drift Detected:          {drift_found}")
        print(f" - Circuit Breaker Tripped: {platform.circuit_breaker.is_circuit_open}")
        print(f" - Shadow Mirroring Active: {platform.circuit_breaker.is_shadow_enabled}")
        print(f" - Trip Rationale:          {platform.circuit_breaker.trip_rationale}")

        await platform.stop()
        print("\n" + "=" * 80)
        print("CAPSTONE PLATFORM DEMONSTRATION COMPLETED SUCCESSFULLY")
        print("=" * 80)
    finally:
        shutil.rmtree(temp_dir)


if __name__ == "__main__":
    asyncio.run(run_capstone_demonstration())
```

### Execution Output & Verification

Run with numpy 2.6.0 and scipy (Python standard-library `asyncio`, `json`, `logging`); no ONNX, PyArrow or FastAPI is installed or needed. The program prints the lines below to stdout; the per-feature PSI and KS lines go to stderr through `logging` (for the shifted window they show PSI $1.119$ and $1.196$ on features 0 and 2 against about $0.02$ to $0.03$ on features 1 and 3, with the Bonferroni level $0.01 / 4 = 0.0025$). The `Prob=` values change from run to run because the demo seeds the champion's random weights with `hash(model_id)`, which Python salts per process; the drift results do not depend on them.

```text
# Output:
================================================================================
CAPSTONE: FULL PRODUCTION MLOPS PLATFORM & SENTINEL DEMONSTRATION
================================================================================

--- 1. Streaming Stable Production Requests (Matching Baseline) ---
Request 0: Status=200, Model=fraud_xgb_champion_v1, Prob=0.87334, Latency=0.13ms
Request 25: Status=200, Model=fraud_xgb_champion_v1, Prob=0.93956, Latency=0.01ms
Request 50: Status=200, Model=fraud_xgb_champion_v1, Prob=0.23698, Latency=0.04ms
Request 75: Status=200, Model=fraud_xgb_champion_v1, Prob=0.16269, Latency=0.01ms

Executing Scheduled Background Drift Scan (Clean State)...
Drift Scan Result: Drift Detected = False | Circuit Open = False

--- 2. Injecting Severe Covariate Shift into Ingress Stream ---
Feature 0: N(10, 2) -> N(16, 5); Feature 2: N(10, 2) -> N(17.5, 4)...

--- 3. Executing Drift Scan on Shifted Telemetry Data ---

Final Sentinel Evaluation:
 - Drift Detected:          True
 - Circuit Breaker Tripped: True
 - Shadow Mirroring Active: False
 - Trip Rationale:          Significant Covariate Drift: Feature 0 breached (PSI=1.119, p=7.90e-40), Feature 2 breached (PSI=1.196, p=3.71e-52)

================================================================================
CAPSTONE PLATFORM DEMONSTRATION COMPLETED SUCCESSFULLY
================================================================================
```

---

## Common mistakes and how to fix them

> [!pitfall]
> **Silent `QueueFull` Drops & Blocking Disk I/O:** Never swallow `QueueFull` with `pass` without incrementing a Prometheus drop counter, and never run synchronous file/S3 writes or $O(N\log N)$ KS-tests inside the FastAPI inference event loop. Decouple telemetry I/O to background threads/daemons and verify Envoy config hashes via bidirectional webhooks on rollback.

| Antipattern / Failure Mode | Root Cause Mechanism | Catastrophic System Impact | Architectural Remediation |
| :--- | :--- | :--- | :--- |
| **Telemetry Buffer Overflow Blindness** | In-memory telemetry queue lacks a backpressure drop policy; during a 50,000 QPS spike, queue consumes 10GB of RAM. | Node experiences an Out-of-Memory (OOM) kill; serving pod terminates abruptly, creating customer-facing outages. | Implement a bounded ring-buffer queue (`maxsize=10000`). If queue is full, drop non-critical telemetry (`put_nowait()`) with error metrics rather than blocking inference. |
| **Telemetry I/O Thread Starvation** | Asynchronous FastAPI event loop directly executes blocking disk/S3 writes (`with open(...) as f:`). | Disk I/O blocks the single-threaded Python event loop; inference P99 latency spikes from 8ms to 1,200ms. | Offload all disk and network I/O to background threadpool executors (`asyncio.to_thread` or standalone daemon worker processes). |
| **Drift Computation Lockup** | Background drift sentinel runs expensive $\mathcal{O}(N \log N)$ sorting and KS-tests on the serving process. | Heavy CPU calculations starve inference threads, degrading production latency SLAs. | Decouple the drift sentinel into a completely separate Kubernetes deployment reading from the shared Parquet lakehouse. |
| **Schema Evolution Poisoning in Telemetry** | A model version introduces a new feature column without notifying the lakehouse telemetry ingestion worker. | Downstream PyArrow / Parquet ingestion jobs fail with schema merge exceptions; monitoring goes completely dark. | Enforce strict schema versioning on telemetry events using Protocol Buffers or JSON Schema contracts. |
| **Phantom Canary Cutover** | Automated circuit breaker trips and redirects traffic, but ingress proxy sidecars fail to reload routing tables. | System logs state that traffic has reverted to Champion, while live users continue routing to the toxic Challenger model. | Implement bidirectional acknowledgment webhooks: circuit breaker asserts that Envoy proxy config hashes have updated before resolving alerts. |

---

## A Constructed Production Incident (Illustrative)

> **A constructed scenario, not a documented incident.** The company, system, dates, figures and quotes in this section are invented to make the failure concrete. No source backs them, so do not cite them as real. Take the failure mechanism from it, not the numbers.

### Monitoring System Silence & Telemetry Queue Overflow: Autonomous Fleet Perception Outage

#### 1. Executive Incident Summary
In October 2024, a commercial autonomous delivery vehicle robotics enterprise suffered a **critical perception degradation across 350 active delivery rovers**. A camera sensor firmware update introduced an undocumented gamma correction shift that degraded obstacle detection confidence by 31%. Despite the severe real-world accuracy degradation, the enterprise MLOps drift monitoring dashboard reported **"System Health: 100% Stable / Zero Drift Detected"** for 16 consecutive hours. The monitoring sentinel was completely silent because an unmonitored in-memory telemetry queue on the edge gateway had silently overflowed during a morning traffic surge, dropping 99.4% of production inference logs before they could reach the lakehouse.

#### 2. Detailed Incident Timeline

| Time (UTC) | Incident Operational Event |
| :--- | :--- |
| **06:00:00** | Over-the-air (OTA) firmware update deployed to 350 autonomous delivery rovers. The update alters camera exposure and gamma curves. |
| **06:15:00** | Autonomous rovers deploy to city sidewalks. Camera sensor inputs to the pedestrian segmentation model shift dramatically: input pixel intensity distribution shifts by $\text{PSI} = 0.54$. |
| **07:00:00** | Rover fleet enters high-density metropolitan areas. Telemetry logging volume spikes from 500 events/sec to 12,000 events/sec. |
| **07:02:15** | The local telemetry daemon's in-memory buffer (`max_size: 5000`) fills completely. The naive logging code caught queue full exceptions with `except QueueFull: pass` without emitting Prometheus counter metrics. |
| **07:02:15 - 22:00:00** | For 15 hours, 99.4% of all live perception telemetry packets are silently dropped into `/dev/null`. |
| **12:00:00** | The scheduled drift sentinel worker queries the lakehouse. It finds only 150 sparse records that managed to slip through the queue before sunrise. |
| **12:05:00** | The sentinel computes drift on the tiny stale sample: $\text{PSI} = 0.03$ (Stable). Monitoring dashboard displays green status indicators. |
| **18:30:00** | Multiple delivery rovers suffer emergency stop maneuvers and minor curb collisions due to pedestrian segmentation false negatives. Field operations calls an emergency safety halt. |
| **22:30:00** | Systems engineers inspect the edge container logs and discover millions of silent buffer drop events. |
| **23:15:00** | Fleet firmware rolled back to baseline exposure profiles. Ground operations resumed the following day. |

**Step 1: Telemetry overflow hides severe drift**
```mermaid
flowchart TD
    A["Firmware update corrupts gamma: severe drift"]
    A --> B["Rover pushes 12,000 telemetry events per second"]
    B --> C["In-memory queue overflows"]
```

**Step 2: Silent drops hide the loss**
```mermaid
flowchart TD
    A["Silent drop: except QueueFull: pass"]
    A --> B["99.4% of telemetry dropped into /dev/null"]
```

**Step 3: False green precedes a safety incident**
```mermaid
flowchart LR
    A["Flush 150 stale events to cloud Parquet lakehouse"] --> B["Sentinel queries telemetry<br/>PSI = 0.03, false green"]
```

**Step 4: Safety operations ground the fleet**
```mermaid
flowchart TD
    A["Multiple autonomous delivery rovers collide with curbs"]
    A --> B["Field safety operations order fleetwide emergency grounding"]
```

#### 3. Root Cause Analysis
1. **Silent Queue Drop Antipattern**: The logging daemon handled queue overflows with a silent `pass` exception block, failing to increment a `telemetry_dropped_packets_total` counter or emit high-severity alerts.
2. **Absence of Sample Completeness Assertions**: The drift sentinel evaluated statistical metrics on whatever records were present in the lakehouse without asserting a **Minimum Expected Observation Volume ($N_{\text{observed}} \ge \lambda_{\text{expected}} \cdot \Delta T$)**. It evaluated a 150-record trickle as if it were a representative sample.
3. **Coupled Edge Logging Architecture**: Telemetry buffering and compression were executed directly on the edge perception gateway without independent persistent disk spools (WAL - Write-Ahead Logging).

#### 4. Remediation & Architectural Hardening
- **Persistent Disk Spooling (RocksDB / SQLite WAL)**: Replaced volatile in-memory queues with local disk-backed persistent write-ahead logs. If network connectivity degrades or the cloud ingestion endpoint backs up, events are spooled safely to NVMe storage.
- **Mandatory Telemetry Completeness Gate**: Updated the Statistical Drift Sentinel to execute a volume completeness check before computing PSI:
  
$$\text{Completeness Ratio} = \frac{N_{\text{observed}}}{\lambda_{\text{expected}} \cdot \Delta t} \ge 0.95$$

  If completeness drops below 95%, the sentinel suppresses drift calculations and fires an immediate **Monitoring Blindness PagerDuty Alert**.
- **Prometheus Telemetry Instrumentation**: Instrumented all queue insertion points with explicit metrics (`telemetry_enqueued_total`, `telemetry_dropped_total`). Added Prometheus alerting if `rate(telemetry_dropped_total[1m]) > 0`.

---

## Interview practice

### Core questions

> [!interview]
> **How do you size an asynchronous telemetry ring buffer for a 10,000 QPS serving tier, and what happens when S3 slows down?**  
> By Little's Law ($L = \lambda W$), with $\lambda_{\text{peak}} = 10,000$ QPS and flush interval $T_{\text{flush}} = 5\text{s}$, you need at least $B_{\text{queue}} = 50,000$ slots ($\approx 12.8\text{MB}$ at 256 bytes/record). If S3 stalls, $W$ grows and the bounded queue fills; use non-blocking `put_nowait()` to drop excess telemetry, increment a Prometheus `telemetry_dropped_total` alert counter, and never block inference or OOM the pod.

> [!interview]
> **How does your drift sentinel decide between triggering automated retraining vs. blocking retraining and paging Data Engineering?**  
> Run a two-tier diagnostic: first evaluate Pandera data integrity contracts (null rates, domain bounds like `price >= 0`, registered categorical tokens). If any contract fails, classify it as an **upstream pipeline bug**, hard-stop retraining so corrupted data isn't baked into weights, and page Data Engineering. Only when 100% of integrity contracts pass AND Bonferroni-corrected drift breaches ($p_{\text{KS}} < \alpha/d \land \text{PSI} \ge 0.20$) do you trigger Continuous Training.

> [!interview]
> **When should you deploy NVIDIA Triton Inference Server vs. vLLM / TensorRT-LLM?**  
> Triton excels at stateless vision, tabular, embedding, and multi-model ensembles using request-level dynamic batching. vLLM / TensorRT-LLM is purpose-built for stateful autoregressive LLMs using **continuous (iteration-level) batching** and **PagedAttention** to cut KV-cache fragmentation by ~96%. In enterprise fleets, you can unify both by running vLLM as a Triton backend.

### Advanced: senior drills

#### Question 1: How do you architect an end-to-end MLOps serving and monitoring platform that achieves sub-10ms P99 inference while logging 100% of rich feature telemetry to a data lakehouse?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**
Achieving sub-10ms P99 inference while capturing full telemetry requires **complete asynchronous decoupling** of the serving critical path from the observability pipeline:

1. **Synchronous Inference Critical Path (Sub-10ms)**:
   - Ingress request arrives via HTTP/2 or gRPC at a high-performance gateway (Envoy / Triton).
   - Validation is executed via compiled C++ schemas (Protobuf) or ultra-fast zero-copy parsers.
   - Forward pass executes on hardware-optimized graph engines (TensorRT on GPU or ONNX Runtime with AVX-512 on CPU).
   - Memory allocation is eliminated via pre-allocated input/output tensor arenas.
   - The response is returned immediately to the client without waiting for logging or network I/O ($T_{\text{total}} \le 6\text{ms}$).
2. **Asynchronous Non-Blocking Telemetry Handoff**:
   - The inference thread pushes a pointer to the request-response record into an in-memory lock-free ring buffer (e.g., LMAX Disruptor pattern or bounded `asyncio.Queue`).
   - If the ring buffer approaches $90\%$ capacity, the system engages load-shedding policies (e.g., downsampling telemetry from $100\%$ to $10\%$) rather than backpressuring the inference thread.
3. **Batch Streaming to Lakehouse**:
   - A dedicated daemon worker thread drains the ring buffer, serializing events into columnar Apache Arrow record batches in memory.
   - The worker flushes Arrow batches to cloud object storage (S3 / Delta Lake) every 5-10 seconds as Snappy-compressed Parquet files, minimizing network roundtrips and avoiding small-file proliferation.
4. **Decoupled Analytical Drift Sentinel**:
   - A completely independent Kubernetes worker pod queries the lakehouse partitions via distributed SQL (Trino / DuckDB / Spark) on a 15-minute sliding schedule, computing vectorized PSI and KS metrics without consuming a single CPU cycle on the inference cluster.

</details>

---

#### Question 2: In an automated continuous retraining architecture, how do you prevent the "Retraining Feedback Cascade" where a retrained model destabilizes downstream systems?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**
A Retraining Feedback Cascade occurs when an automated retraining pipeline promotes a model that alters downstream user actions, which then flow back into the next training partition as biased inputs, causing progressive parameter collapse across subsequent retraining iterations.

**Architectural Prevention Strategies:**
1. **Randomized Exploration Holdout (The Epsilon Stream)**:
   - Reserve a permanent 1-5% partition of live production traffic that is **never exposed to model predictions**.
   - This control group is served via uniform random recommendations or static rule-based heuristics.
   - Subsequent automated retraining pipelines draw a mandatory $20-30\%$ of their training labels exclusively from this un-modeled exploration split, injecting unbiased counterfactual ground truth into the gradient optimization landscape.
2. **Multi-Horizon Tournament Safety Gates**:
   - Challenger models must beat the Champion not only on the immediate validation split, but across multiple historical test sets representing distinct operational regimes (e.g., normal business days, holiday surges, supply shock periods).
3. **Automated Retraining Hysteresis & Damping**:
   - Cap model parameter weight shifts: enforce an $L_2$ proximal regularization term anchoring retrained weights to the prior Champion's weights:
     
$$\mathcal{L}_{\text{prox}}(\theta) = \mathcal{L}(D; \theta) + \frac{\lambda_{\text{anchor}}}{2} \|\theta - \theta_{\text{champ}}\|_2^2$$

   - Enforce cooldown limits: regardless of drift alerts, prohibit automated model promotions from occurring more frequently than once every 48 hours.

</details>

---

#### Question 3: How do you design a graceful degradation strategy when the primary real-time ML feature store (e.g., Feast / Redis) suffers a complete network outage?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**
A resilient MLOps serving engine must never allow an external database dependency to cause a hard service outage. We implement a **Three-Tier Graceful Degradation Hierarchy**:

1. **Tier 1: Local In-Memory LRU Cache (Fast Path)**:
   - Inference pods maintain a high-speed local in-memory LRU cache (e.g., 500MB RAM using `cachetools` or shared memory) caching the most frequently requested entity feature vectors.
   - If the central Redis cluster fails or network partitions occur, the pod serves features from the local cache with a $70-80\%$ hit rate for active users.
2. **Tier 2: Imputation via Global Demographic Defaults (Fallback Path)**:
   - For cache misses, the inference gateway intercepts the feature lookup timeout ($> 15\text{ms}$).
   - The engine replaces missing dynamic features with pre-compiled, offline-calculated median/mode feature vectors (e.g., median user transaction volume, regional average balance).
   - A boolean feature indicator `is_imputed_fallback = True` is appended to the feature vector.
3. **Tier 3: Deterministic Rule-Based Heuristic Engine (Safety Net)**:
   - If feature store errors persist for $> 30\text{ seconds}$ and local cache hit rates drop below $50\%$, an automated circuit breaker trips.
   - Live traffic is routed around the complex machine learning model to a deterministic, zero-dependency heuristic rule engine (e.g., static credit policy rules or popularity-based recommendations).
   - Telemetry emits a critical PagerDuty incident alert while client requests continue receiving valid HTTP 200 responses with zero downtime.

</details>

---

#### Question 4: How do you mathematically and architecturally determine whether an observed statistical drift requires immediate automated retraining versus manual data engineering investigation?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**
Not all statistical drift is benign data drift that can be resolved by automated retraining. Retraining a model on corrupted upstream features merely encodes the corruption into the model weights.

**Two-Tier Diagnostic Classification Matrix:**

```
                                  DATA DRIFT (P(X) Shift)
                                             |
                     +-----------------------+-----------------------+
                     |                                               |
             Schema / Integrity Breach                        Natural Societal Shift
       (Nulls, Range Violations, New Types)           (Smooth Mean Shift, Known Seasonality)
                     |                                               |
                     v                                               v
        [ HARD STOP: DO NOT RETRAIN ]                   [ AUTOMATED RETRAINING APPROVED ]
        - Upstream pipeline bug                         - Macro environment shift
        - Dispatch Data Eng PagerDuty                   - Trigger Continuous Training DAG
        - Fallback to Heuristic Rule Engine             - Execute Champion/Challenger Gate
```

**Architectural Automated Decision Engine:**
1. **Pre-Drift Data Integrity Contract Evaluation**:
   Before evaluating PSI or KS metrics, the sentinel evaluates strict Pandera data contracts:
   - Check 1: Did any non-nullable column experience a non-zero null rate?
   - Check 2: Did any feature value breach physical/mathematical domain bounds (e.g., `age < 0` or `price < 0`)?
   - Check 3: Did a categorical column encounter unexpected, unregistered token strings?
   *Decision Rule*: If **any** integrity check fails, the platform classifies the anomaly as an **Upstream Pipeline Bug**. Automated retraining is strictly blocked. An incident is routed to the data platform engineering team.
2. **Statistical Shift with Valid Contracts**:
   If 100% of data contract checks pass, but:
   
$$\text{PSI}(X_j) > 0.20 \quad \text{and} \quad p_{\text{KS}} < \frac{\alpha}{D}$$

   The anomaly is classified as an **Organic Covariate Shift**. The sentinel approves the retraining webhook, triggering the continuous retraining pipeline with automated tournament evaluation gates.

</details>

---

#### Question 5: What are the trade-offs of deploying Triton Inference Server with dynamic batching versus deploying specialized LLM serving engines like vLLM / TensorRT-LLM?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**
While both systems execute high-performance inference, they are optimized for fundamentally different computational workloads:

| Architectural Dimension | NVIDIA Triton Inference Server | vLLM / TensorRT-LLM |
| :--- | :--- | :--- |
| **Primary Workload Domain** | Traditional Deep Learning: Vision (CNNs), Tabular (MLPs, GBDTs), Audio, Embedding models, Classical NLP. | Autoregressive Large Language Models (LLMs) and Vision-Language Models (VLMs). |
| **Batching Mechanism** | **Static / Request-Level Dynamic Batching**: Requests wait in queue for $\Delta t$ or $B_{\text{max}}$, then execute a fixed-dimension batched matrix multiplication. | **Continuous (Iteration-Level) Batching**: Batches are dynamically updated at every single token generation step. Completed sequences leave; new requests join mid-generation. |
| **Memory Architecture** | Standard CUDA memory allocations and tensor arenas. | **PagedAttention**: Manages KV-cache memory using virtual memory paging, eliminating 96% of KV-cache memory fragmentation. |
| **Multi-Model Support** | World-class multi-model concurrency: serves dozens of heterogeneous models (PyTorch, ONNX, TensorRT, Python) on a single GPU. | Single foundation model focus with multi-LoRA dynamic adapter support. |
| **Statefulness** | Stateless request-response execution. | Highly stateful KV-cache retention across multi-turn generation steps. |

**Architectural Synthesis:**
- Use **Triton Inference Server** for core enterprise ML pipelines: fraud classification, CTR ranking, feature embeddings, object detection, and multi-model ensemble pipelines.
- Use **vLLM / TensorRT-LLM** for generative AI pipelines: conversational chat, code generation, and long-context document synthesis.
- *Enterprise Pattern*: Deploy vLLM as an internal backend engine routed through Triton via the Triton-vLLM backend, unifying governance, metrics exposition, and ingress security across the enterprise fleet.

</details>

---

> [!cheatsheet] Capstone Production MLOps Platform — Master Cheat Sheet
> ### 1. Queueing, Availability & Joint Drift Equations
> - **Little's Law Buffer:** $B_{\text{queue}} \ge \lambda_{\text{peak}} \cdot T_{\text{flush}}$; $M_{\text{queue}} = B_{\text{queue}} \cdot S_{\text{record}}$.
> - **Availability:** $A = \frac{\text{MTBF}}{\text{MTBF} + \text{MTTR}}$ (assumed $\text{MTBF} = 720\text{h}$; $\text{MTTR}: 4\text{h} \to 500\text{ms}$ moves modelled availability $99.45\% \to 99.99998\%$).
> - **Bonferroni Joint Drift:** Trigger iff $\exists j: p_{\text{KS}}(x_j) < \frac{\alpha}{d} \land \text{PSI}(x_j) \ge 0.20$.
>
> ### 2. Two-Tier Drift Triage & Serving Engines
> - **Integrity Breach (Nulls, Bounds, Unknown Tokens):** **HARD STOP** retraining $\to$ page Data Eng + heuristic fallback.
> - **Valid Contracts + Drift:** Approve CT retraining webhook + Champion/Challenger gate.
> - **Triton vs. vLLM:** Triton for static/dynamic-batching vision/tabular/embeddings; vLLM/TensorRT-LLM for continuous batching + PagedAttention LLMs.
>
> ### 3. End-to-End Platform Checklist
> - [ ] Offload disk/S3 telemetry writes via `asyncio.to_thread` or daemon workers; emit drop counters on `QueueFull`
> - [ ] Isolate the Drift Sentinel in a separate K8s deployment reading Parquet lakehouse partitions
> - [ ] Enforce Protobuf/JSON Schema versioning on telemetry events to prevent ingestion blackouts
> - [ ] Verify Envoy proxy config hashes with bidirectional webhooks after every circuit-breaker rollback

---

#### Try It Live (Browser Python)

Run this pure-Python **Little's Law Buffer Sizer, Availability Calculator, and Two-Tier Drift Triage Engine**:

```python
import math

# 1. Little's Law telemetry buffer sizing
lam_peak_qps, t_flush_s, record_bytes = 10_000, 5.0, 256
b_queue = int(lam_peak_qps * t_flush_s)
m_mb = (b_queue * record_bytes) / (1024 * 1024)
print(f"Min Buffer: {b_queue:,} records ({m_mb:.2f} MB)")

# 2. Availability: manual 4h MTTR vs automated 500ms circuit breaker
mtbf_h = 720.0
a_manual = mtbf_h / (mtbf_h + 4.0)
a_auto = mtbf_h / (mtbf_h + (0.5 / 3600.0))
print(f"Availability: Manual={a_manual*100:.4f}% | Automated={a_auto*100:.5f}%")

# 3. Two-Tier Drift Triage (Bonferroni alpha/d + Pandera integrity check)
alpha, d = 0.01, 20
bonf_alpha = alpha / d  # 0.0005

def triage(contract_ok, p_ks, psi):
    if not contract_ok:
        return "HARD_STOP: Upstream Data Bug -> Page Data Eng (Do NOT Retrain)"
    if p_ks < bonf_alpha and psi >= 0.20:
        return "TRIGGER_CT: Organic Covariate Shift -> Launch Retraining + Tournament"
    return "HEALTHY: Continue Monitoring"

print("Case A (nulls=True):", triage(False, 0.0001, 0.54))
print("Case B (valid, shifted):", triage(True, 0.0002, 0.28))
print("Case C (valid, mild):", triage(True, 0.0020, 0.12))
```

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Capstone Production MLOps Quiz](/practice/quiz/ml-ops-capstone-pipeline-drift/).

<details>
<summary><strong>1. Using Little's Law ($B_{\text{queue}} \ge \lambda_{\text{peak}} \cdot T_{\text{flush}}$), what buffer capacity is needed for 10,000 QPS with a 5-second flush interval?</strong></summary>

$10,000 \times 5 = 50,000$ records ($\approx 12.8\text{ MB}$ at 256 bytes per record).
</details>

<details>
<summary><strong>2. Why did the autonomous rover fleet's monitoring dashboard show "100% Stable" for 16 hours during a 31% perception drop?</strong></summary>

The edge telemetry queue (`max_size: 5000`) overflowed at 12,000 events/sec and swallowed `QueueFull` exceptions silently (`except QueueFull: pass`) without Prometheus drop metrics, starving the drift sentinel of 99.4% of live data.
</details>

<details>
<summary><strong>3. If you test $d = 20$ features independently at $\alpha = 0.01$, what is the system-wide false positive probability $\alpha_{\text{system}}$ without Bonferroni correction?</strong></summary>

$1 - (1 - 0.01)^{20} \approx 18.2\%$.
</details>

<details>
<summary><strong>4. What is "Phantom Canary Cutover," and how do you prevent it?</strong></summary>

The circuit breaker logs a rollback while Envoy sidecars fail to reload routing tables, leaving users on the toxic Challenger. Prevent it with bidirectional acknowledgment webhooks verifying that Envoy proxy config hashes updated.
</details>

<details>
<summary><strong>5. Why must background drift KS-tests and disk/S3 writes never run inside the FastAPI inference event loop?</strong></summary>

Blocking disk/S3 I/O and $O(N\log N)$ sorting starve the single-threaded async event loop and spike inference P99 latency from <10ms to >1,200ms; isolate them to `asyncio.to_thread` and a separate Kubernetes Drift Sentinel deployment.
</details>

<details>
<summary><strong>6. What two architectural innovations make vLLM / TensorRT-LLM superior to standard Triton dynamic batching for autoregressive LLMs?</strong></summary>

**Continuous (iteration-level) batching** (adding/evicting sequences at every token step) and **PagedAttention** (virtual-memory paging of KV-cache to eliminate ~96% fragmentation).
</details>

## Summary

- **Latency-Isolated Serving:** Keep inference <10ms on ONNX/Triton, run Shadow mirroring asynchronously, and size ring-buffered telemetry via Little's Law with explicit `QueueFull` drop alerts.
- **Self-Healing Recovery:** Automated circuit breakers with bidirectional Envoy hash verification cut MTTR from hours to ~500ms, which in the model (assumed 720 h MTBF, degraded-model incidents only) raises availability from 99.45% to ~99.99998%.
- **Contract-First Drift Triage:** Separate upstream pipeline bugs (Pandera failures $\to$ hard-stop CT) from organic covariate shifts (valid contracts + Bonferroni $p_{\text{KS}} < \alpha/d \land \text{PSI} \ge 0.20 \to$ trigger CT).
- **Up Next:** [Track 11: Probability & Statistics for ML — From Samples to Populations](../../11-probability-and-statistics-for-ml/00-from-samples-to-populations/README.md) deepens the statistical foundations behind experimentation, drift tests, and uncertainty quantification.

---

[$\leftarrow$ Previous Module](../08-online-experimentation-ab-testing-and-guardrails/README.md) | [Track Overview](../README.md) | [Next Track: Probability & Statistics $\rightarrow$](../../11-probability-and-statistics-for-ml/00-from-samples-to-populations/README.md)
