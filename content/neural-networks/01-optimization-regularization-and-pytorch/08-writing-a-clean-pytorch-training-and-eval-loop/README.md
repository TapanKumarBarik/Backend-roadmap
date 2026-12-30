# Module 08: Structuring Production-Clean PyTorch Training and Evaluation Loops with AMP and Fault Tolerance

<!-- hero: hld -->
> **Estimated Time:** ~25 min reading · 30–45 min hands-on · **Compute:** CPU-compatible (GPU optional for larger runs)

> [!sixty]
> 1. **Use `zero_grad(set_to_none=True)` to save memory and bandwidth.** Deallocating `.grad` instead of writing `0.0f` lets `backward()` assign directly rather than read-modify-write.
> 2. **FP16 AMP needs `GradScaler`; BF16 usually does not.** FP16 underflows below $5.96 \times 10^{-8}$, requiring `scaler.scale(loss).backward()`, `scaler.unscale_(opt)` before clipping, and `scaler.step(opt)`.
> 3. **Guard `scheduler.step()` against skipped AMP steps.** If `GradScaler` detects `Inf`/`NaN`, it skips `optimizer.step()` and shrinks the scale (`scale_after < scale_before`)—stepping the LR scheduler anyway desynchronizes the schedule.
> 4. **Divide loss by $K$ in gradient accumulation.** Because `backward()` sums gradients, calling `(loss / K).backward()` over $K$ microbatches yields the exact global-batch gradient.
> 5. **Atomic checkpointing prevents preemption corruption.** Write state (`model`, `optimizer`, `scheduler`, `scaler`, `step`) to a `.tmp` file, `fsync`, and `os.replace()` atomically.

> **Prerequisites:** [Module 07: PyTorch nn.Module Architecture, Custom Datasets, High-Throughput DataLoaders, and Worker Multiprocessing](../07-nn-module-datasets-dataloaders-and-transforms/README.md)  
> **Estimated Time:** 35–40 min reading · 25 min hands-on · **Compute:** CPU-first (runs end-to-end on CPU; AMP/GradScaler paths activate automatically when a CUDA GPU is available)  
> **Target Audience:** Senior ML Infrastructure Engineers, Distributed Training Architects, and Staff MLOps Engineers.

## Roadmap

A naive five-line PyTorch loop works on a toy laptop script and silently fails on multi-GPU clusters—stalling on FP16 underflow, desynchronizing LR schedules on overflow skips, or corrupting checkpoints during spot-instance preemptions.

After this lecture you will be able to:
- Explain why `zero_grad(set_to_none=True)` reduces GPU memory traffic and how FP16 vs. BF16 dynamic ranges govern `GradScaler` usage.
- Sequence AMP `scale`, `unscale_`, `clip_grad_norm_`, `step`, `update`, and overflow-guarded `scheduler.step()` over $K$-step gradient accumulation.
- Write memory-safe validation loops using `model.eval()`, `torch.inference_mode()`, and detached scalar/streaming metrics.
- Implement crash-safe atomic checkpointing (`temp` file + `os.replace()`) saving model, optimizer, scheduler, scaler, and RNG states.

> [!key]
> A production training loop enforces strict step ordering—`loss / K` accumulation, `scaler.unscale_` before gradient clipping, overflow-guarded `scheduler.step()`, `inference_mode()` evaluation, and atomic checkpointing.

---

## Why this matters

In academic tutorials, a PyTorch training loop is often reduced to five lines of code:
```python
for x, y in loader:
    optimizer.zero_grad()
    loss = criterion(model(x), y)
    loss.backward()
    optimizer.step()
```

In production, running this naive loop on high-end accelerator clusters (e.g., NVIDIA H100, A100, or TPU v5p) is catastrophic. A production training system must coordinate:
1. **Automatic Mixed Precision (AMP):** Dynamic loss scaling to prevent IEEE 754 float16 underflow while sustaining peak Tensor Core FLOPs.
2. **Gradient Accumulation & Clipping:** Emulating massive global batch sizes across physical memory constraints while preventing gradient explosion.
3. **Decoupled Step Ordering:** Managing conditional optimizer updates and ensuring learning rate schedulers do not desynchronize during gradient overflow events.
4. **Memory-Safe Validation Protocols:** Aggregating evaluation metrics over millions of test records without accumulating GPU tensors in VRAM.
5. **Fault-Tolerant Atomic Checkpointing:** Surviving node preemptions and hardware failures without corrupting checkpoint files.

A single flaw in any of these components can silently destroy weeks of compute. This module presents the mathematical theory, architectural patterns, and a complete, publication-grade `ProductionTrainer` implementation designed for high-availability enterprise environments.

> [!NOTE]
> **Digit Recognition Flagship Project (Stages 4–6 of 8):** This module continues the flagship project started in [Track 00, Module 09 (`00/09`)](../../00-perceptrons-mlps-and-backpropagation/09-capstone-mlp-from-scratch-in-numpy/README.md) (Stages 1–3 in NumPy). Here you port the `load_digits` classifier into a clean PyTorch `ProductionTrainer` with **Stage 4** (CPU-first/GPU device & deterministic seeding), **Stage 5** (atomic checkpoint save/resume), and **Stage 6** (train/validation learning-curve plotting and diagnostics). You will upgrade it to a spatial CNN in [Track 02, Module 02](../../02-convolutional-neural-networks-and-vision/02-classic-cnns-lenet-alexnet-vgg/README.md) (Stages 7–8).

---

## How it works

Trace one gradient-accumulated update (`K = 2` microbatches of `batch_size = 4`, global batch `8`) with deterministic seeding and CPU-first execution:

1. **CPU-first vs. GPU & deterministic seeds:**
   - `device = torch.device("cuda" if torch.cuda.is_available() else "cpu")`; enable `torch.amp.autocast("cuda")` only when `device.type == "cuda"` (CPU runs cleanly in `float32`).
   - Fix `torch.manual_seed(42)`, `np.random.seed(42)`, and `torch.backends.cudnn.deterministic = True` so loss curves are reproducible across runs.
2. **Microbatch accumulation (`shape (4, 64) -> (4, 10)` logits):**
   - Microbatch 1: `loss_1 = 2.30`, call `(loss_1 / 2).backward()` -> accumulates `0.5 * grad_1`.
   - Microbatch 2: `loss_2 = 2.10`, call `(loss_2 / 2).backward()` -> accumulates `0.5 * (grad_1 + grad_2)`, matching a single `batch_size = 8` step!
   - Then `scaler.unscale_(opt)` -> `clip_grad_norm_(model.parameters(), 1.0)` -> `scaler.step(opt)` -> `scaler.update()` -> `scheduler.step()` (only if `scale_after >= scale_before`).
3. **Checkpointing & learning curves:** Save `{model, optimizer, scheduler, scaler, epoch, rng_state}` atomically via `.tmp` + `os.replace()` so preempted runs resume cleanly, and plot `train_loss` vs. `val_loss` per epoch to spot underfitting (both high), overfitting (train falls while val rises), or LR bounce (spiking curves).

**Predict before you slide:** Predict how gradient norm and activation stability behave across depth before clipping or normalization kicks in. Test your prediction in the interactive lab:

<!-- play: nn-init-gradient-lab -->

---

## 1. Production Training Loop Anatomy & Mathematical Foundations

**Step 1: Prepare a microbatch and scale its loss**

```mermaid
flowchart TD
    Zero["zero_grad(set_to_none=True)<br/>once per accumulation window"] --> Forward["Autocast forward pass<br/>compute loss in FP16 or BF16"]
    Forward --> Scale["Scale loss: S · (L/K)<br/>K is accumulation steps"]
```

**Step 2: Accumulate scaled gradients until the window is complete**

```mermaid
flowchart TD
    Scale["Scaled loss"] --> Backward["backward()<br/>accumulates scaled gradients S · g"]
    Backward --> Check{"Step % K == 0?"}
    Check -->|No| Next["Fetch next batch"]
    Check -->|Yes| Complete["Accumulation window complete"]
```

**Step 3: Unscale and clip the true gradients**

```mermaid
flowchart TD
    Complete["Accumulation window complete"] --> Unscale["scaler.unscale_(optimizer)<br/>g = (S · g) / S"]
    Unscale --> Clip["clip_grad_norm_<br/>clips unscaled gradients"]
```

**Step 4: Step the optimizer and update the loss scale**

```mermaid
flowchart TD
    Clip["Clipped true gradients"] --> Step["scaler.step(optimizer)<br/>skip if Inf or NaN"]
    Step --> Update["scaler.update()<br/>adjust scale S"]
```

**Step 5: Advance the scheduler only after an optimizer step**

```mermaid
flowchart TD
    Update["Did optimizer step?"] -->|Yes| Schedule["scheduler.step()<br/>advance learning rate"]
    Update -->|No, Inf or NaN| Keep["Do not step scheduler<br/>preserve schedule alignment"]
    Schedule --> Next["Fetch next batch"]
    Keep --> Next
```

### 1. `optimizer.zero_grad(set_to_none=True)`

Traditional `optimizer.zero_grad()` invokes a CUDA kernel that writes `0.0f` to every floating-point entry in `p.grad` across all parameters.
By passing `set_to_none=True`:
- Instead of executing zeroing kernels on the GPU, PyTorch deallocates the gradient tensor by setting `p.grad = None`.
- The GPU caching allocator marks the underlying memory blocks as free, reducing peak memory footprints during the forward pass.
- When `loss.backward()` reaches the parameter's `AccumulateGrad` node, it performs a **direct memory assignment** (`p.grad = incoming_grad`) rather than a read-modify-write addition (`p.grad += incoming_grad`), eliminating memory bus traffic.

### 2. Automatic Mixed Precision & IEEE 754 Precision Dynamics

Standard deep learning models default to IEEE 754 single-precision float32. Modern accelerator Tensor Cores, however, achieve 4x to 16x higher computational throughput when operating in reduced precision formats (FP16 or BF16).

| Precision Format | Sign Bits | Exponent Bits | Mantissa (Fraction) Bits | Exponent Bias | Dynamic Range | Smallest Normal Positive |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Float32 (FP32)** | 1 | 8 | 23 | 127 | $\approx 10^{-38} \dots 10^{38}$ | $1.17 \times 10^{-38}$ |
| **Float16 (FP16)** | 1 | 5 | 10 | 15 | $\approx 10^{-5} \dots 6.55 \times 10^{4}$ | $6.10 \times 10^{-5}$ |
| **Bfloat16 (BF16)** | 1 | 8 | 7 | 127 | $\approx 10^{-38} \dots 10^{38}$ | $1.17 \times 10^{-38}$ |

In FP16, any gradient magnitude smaller than $2^{-24} \approx 5.96 \times 10^{-8}$ underflows to absolute zero ($0.0$). In deep neural networks, a large fraction of weight gradients naturally reside in the range $[10^{-7}, 10^{-4}]$. Without loss scaling, these gradients underflow, leading to complete training stagnation.

> [!model]
> Think of `GradScaler` in FP16 AMP like **weighing milligrams on a kitchen scale that only reads grams**: you multiply the sample by $65{,}536$ (`scaler.scale`) before putting it on the scale (`backward()`), divide back down (`scaler.unscale_`) before checking the speed limit (`clip_grad_norm_`), and if the scale overflows, you skip the step and halve the multiplier instead of advancing the recipe (`scheduler.step()`).

### 3. Dynamic Loss Scaling Mathematics (`torch.amp.GradScaler`)

To prevent FP16 gradient underflow, `GradScaler` multiplies the objective loss $\mathcal{L}$ by a dynamic scaling factor $S \in \mathbb{R}^+$ prior to backward propagation:

$$\mathcal{L}_{\text{scaled}} = S \cdot \mathcal{L}$$

By linearity of differentiation, the computed gradients are scaled by the exact same factor:

$$\nabla_\theta \mathcal{L}_{\text{scaled}} = \nabla_\theta (S \cdot \mathcal{L}) = S \cdot \nabla_\theta \mathcal{L}$$

This shifts small gradients into the representable dynamic range of FP16. Before the optimizer updates the parameters, the gradients must be unscaled:

$$\nabla_\theta \mathcal{L} = \frac{1}{S} \nabla_\theta \mathcal{L}_{\text{scaled}}$$

#### The Dynamic Scale Adaptation Algorithm

1. **Initialization:** Set initial scale $S_0 = 2^{16} = 65,536$, growth factor $\gamma_{\text{growth}} = 2.0$, backoff factor $\gamma_{\text{backoff}} = 0.5$, and growth interval $N_{\text{growth}} = 2,000$.
2. **Inf/NaN Inspection:** After unscaling, the scaler inspects all parameter gradients:
   
   $$\text{has\_overflow} = \bigvee_{\theta \in \Theta} \left( \exists x \in \nabla_\theta \mathcal{L} : \text{isnan}(x) \lor \text{isinf}(x) \right)$$

3. **Branching Update:**
   - **If $\text{has\_overflow} == \text{True}$:**
     - **Skip Optimizer Step:** The optimizer does not update the weights, preventing corrupted numbers from entering momentum buffers.
     - **Scale Backoff:**
       
       $$S_{t+1} = \max\left(1.0, S_t \cdot \gamma_{\text{backoff}}\right)$$

     - **Reset Counter:** Consecutive valid step counter $c = 0$.
   - **If $\text{has\_overflow} == \text{False}$:**
     - **Execute Optimizer Step:** Parameters are safely updated.
     - **Increment Counter:** $c = c + 1$.
     - **Scale Growth:** If $c == N_{\text{growth}}$:
       
       $$S_{t+1} = S_t \cdot \gamma_{\text{growth}}, \quad c = 0$$

### 4. Gradient Clipping with Scaled Gradients

Gradient norm clipping limits the total $L_2$ norm of all parameters combined:

$$\|g\|_2 = \sqrt{\sum_{\theta \in \Theta} \|\nabla_\theta \mathcal{L}\|_2^2}$$

$$g_{\text{clipped}} = g \cdot \min\left(1.0, \frac{\text{max\_norm}}{\|g\|_2 + \epsilon}\right)$$

> [!CAUTION]
> **The Unscaling Order Imperative:** You must invoke `scaler.unscale_(optimizer)` **before** calling `clip_grad_norm_()`.
> If you clip before unscaling, you are computing the norm of $S \cdot g$. Because $S \gg 1$, the norm will artificially appear massive, causing PyTorch to scale down valid gradients by an extra factor of $S$, effectively freezing the network!

### 5. Gradient Accumulation Mechanics

When training large models where physical GPU memory restricts the micro-batch size to $B_{\text{micro}}$, we can emulate an effective batch size $B_{\text{eff}} = B_{\text{micro}} \cdot K$ by accumulating gradients across $K$ sub-steps.

To maintain identical mathematical dynamics, the loss computed on each micro-batch must be scaled by $\frac{1}{K}$:

$$\mathcal{L}_{\text{total}} = \frac{1}{B_{\text{eff}}} \sum_{i=1}^{B_{\text{eff}}} \ell(x_i, y_i) = \frac{1}{K} \sum_{k=1}^K \left( \frac{1}{B_{\text{micro}}} \sum_{j=1}^{B_{\text{micro}}} \ell(x_{k, j}, y_{k, j}) \right)$$

```python
# Scaling by 1/K inside the accumulation loop
loss = criterion(outputs, targets)
loss = loss / accumulation_steps
scaler.scale(loss).backward()
```

---

## 2. Evaluation Protocol: Inference Mode and Memory-Safe Metrics

In the evaluation phase, subtle bugs can crash production jobs or introduce data leakage:

### `model.eval()` vs `model.train()`

Calling `model.eval()` toggles internal state flags across specific layers:
- **`Dropout`:** Sets dropout probability to $0.0$, scaling weights by $1.0$ (deterministic identity pass).
- **`BatchNorm`:** Freezes batch statistics. Normalization utilizes accumulated persistent buffers (`running_mean` and `running_var`) rather than computing mini-batch statistics.

### `torch.no_grad()` vs `torch.inference_mode()`

`torch.inference_mode()` is a hardened, higher-performance replacement for `torch.no_grad()`:
- **`torch.no_grad()`:** Disables dynamic graph recording. However, it still maintains tensor metadata tracking (view tracking and version counter increments).
- **`torch.inference_mode()`:** Completely disables both autograd graph recording AND version tracking. Tensors created inside inference mode cannot be mutated or saved for backward passes, eliminating C++ runtime overhead and maximizing throughput.

### VRAM-Safe Metric Aggregation

```python
# ❌ CATASTROPHIC ANTIPATTERN: Accumulating GPU tensors across evaluation
val_preds = []
for x, y in val_loader:
    preds = model(x)
    val_preds.append(preds)  # 💥 OOM: Retains every prediction tensor in GPU VRAM!

# ✅ CORRECT: Running accumulator pattern on CPU primitives
total_loss = 0.0
total_correct = 0
total_samples = 0

with torch.inference_mode():
    for x, y in val_loader:
        x, y = x.to(device, non_blocking=True), y.to(device, non_blocking=True)
        logits = model(x)
        loss = criterion(logits, y)
        
        batch_size = y.size(0)
        total_loss += loss.item() * batch_size
        preds = logits.argmax(dim=-1)
        total_correct += (preds == y).sum().item()
        total_samples += batch_size

final_val_loss = total_loss / total_samples
final_val_acc = total_correct / total_samples
```

---

## 3. Checkpointing & Atomic State Serialization

In large-scale training, compute nodes are frequently preempted (e.g., AWS EC2 Spot instances or Slurm job timeouts). Writing checkpoints naively using `torch.save(state, "model.pt")` risks creating corrupt, truncated files if the process is killed mid-write.

**Step 1: Direct writes can leave a truncated checkpoint**

```mermaid
sequenceDiagram
    participant Trainer
    participant Files as Filesystem
    participant Signal as SIGTERM

    Trainer->>Files: Open checkpoint.pt and stream bytes
    Signal->>Trainer: Preempt process
    Note over Files: Target file may be partial or empty
    Trainer->>Files: Next run attempts torch.load()
    Files-->>Trainer: Load fails on corrupted checkpoint
```

**Step 2: Atomic replacement preserves the previous checkpoint**

```mermaid
sequenceDiagram
    participant Trainer
    participant Files as Filesystem
    participant Signal as SIGTERM

    Trainer->>Files: Write state to a temporary file
    Trainer->>Files: Flush and call os.fsync(fd)
    Trainer->>Files: os.replace(temp, checkpoint.pt)
    Note over Files: Rename switches the target atomically
    Signal->>Trainer: Preempt process
    Files-->>Trainer: Target is a complete checkpoint
```

---

## Build it step by step: Enterprise `ProductionTrainer`

Below is an industrial-strength, publication-grade `ProductionTrainer` implementation supporting:
- Automatic Mixed Precision (`autocast` + `GradScaler`).
- Gradient accumulation over $K$ steps.
- Gradient norm clipping.
- Decoupled, overflow-aware scheduler stepping.
- Memory-safe validation tracking.
- Atomic checkpointing with POSIX filesystem sync.
- Early stopping with patience and delta thresholds.

```python
"""
production_trainer.py
Publication-grade PyTorch training and evaluation harness with mixed precision,
gradient accumulation, atomic checkpointing, and fault tolerance.
"""

import os
import sys
import time
import tempfile
import dataclasses
from typing import Optional, Dict, Any, Tuple
import torch
import torch.nn as nn
from torch.utils.data import DataLoader


@dataclasses.dataclass
class TrainerConfig:
    device: str = "cuda" if torch.cuda.is_available() else "cpu"
    mixed_precision: bool = True  # Uses FP16 AMP on CUDA
    grad_accum_steps: int = 1
    max_grad_norm: float = 1.0
    num_epochs: int = 10
    checkpoint_dir: str = "./checkpoints"
    checkpoint_interval_epochs: int = 1
    early_stopping_patience: int = 3
    early_stopping_min_delta: float = 1e-4


class ProductionTrainer:
    def __init__(
        self,
        model: nn.Module,
        optimizer: torch.optim.Optimizer,
        criterion: nn.Module,
        train_loader: DataLoader,
        val_loader: DataLoader,
        scheduler: Optional[torch.optim.lr_scheduler._LRScheduler] = None,
        config: Optional[TrainerConfig] = None
    ):
        self.config = config or TrainerConfig()
        self.device = torch.device(self.config.device)
        self.model = model.to(self.device)
        self.optimizer = optimizer
        self.criterion = criterion.to(self.device)
        self.train_loader = train_loader
        self.val_loader = val_loader
        self.scheduler = scheduler

        # Initialize GradScaler for FP16 Mixed Precision
        self.use_amp = (self.config.mixed_precision and self.device.type == "cuda")
        self.scaler = torch.amp.GradScaler("cuda", enabled=self.use_amp)

        os.makedirs(self.config.checkpoint_dir, exist_ok=True)
        self.global_step = 0
        self.best_val_loss = float("inf")
        self.patience_counter = 0

    def train_epoch(self, epoch: int) -> float:
        self.model.train()
        running_loss = 0.0
        total_samples = 0
        self.optimizer.zero_grad(set_to_none=True)

        start_time = time.time()
        for batch_idx, (inputs, targets) in enumerate(self.train_loader):
            inputs = inputs.to(self.device, non_blocking=True)
            targets = targets.to(self.device, non_blocking=True)
            batch_size = targets.size(0)

            # 1. Forward Pass under Autocast Context
            with torch.amp.autocast(device_type=self.device.type, dtype=torch.float16, enabled=self.use_amp):
                outputs = self.model(inputs)
                loss = self.criterion(outputs, targets)
                # Scale loss for gradient accumulation
                loss = loss / self.config.grad_accum_steps

            # 2. Backward Pass via GradScaler
            self.scaler.scale(loss).backward()
            running_loss += (loss.item() * self.config.grad_accum_steps) * batch_size
            total_samples += batch_size

            # 3. Accumulation Window Trigger
            if (batch_idx + 1) % self.config.grad_accum_steps == 0 or (batch_idx + 1) == len(self.train_loader):
                # Unscale gradients prior to clipping
                self.scaler.unscale_(self.optimizer)

                # Gradient Norm Clipping
                if self.config.max_grad_norm > 0:
                    torch.nn.utils.clip_grad_norm_(self.model.parameters(), self.config.max_grad_norm)

                # Step Optimizer (Conditionally skipped if Inf/NaN detected)
                scale_before = self.scaler.get_scale()
                step_successful = self.scaler.step(self.optimizer)
                self.scaler.update()
                scale_after = self.scaler.get_scale()

                # Step Scheduler ONLY if optimizer step was NOT skipped
                if self.scheduler is not None and scale_after >= scale_before:
                    self.scheduler.step()

                # Reset Gradients via Memory Deallocation
                self.optimizer.zero_grad(set_to_none=True)
                self.global_step += 1

        elapsed = time.time() - start_time
        epoch_loss = running_loss / total_samples
        print(f"Epoch [{epoch+1}/{self.config.num_epochs}] Train Loss: {epoch_loss:.4f} | Time: {elapsed:.2f}s")
        return epoch_loss

    def evaluate(self) -> Tuple[float, float]:
        self.model.eval()
        total_loss = 0.0
        total_correct = 0
        total_samples = 0

        # High-performance inference mode (disables autograd & version tracking)
        with torch.inference_mode():
            for inputs, targets in self.val_loader:
                inputs = inputs.to(self.device, non_blocking=True)
                targets = targets.to(self.device, non_blocking=True)
                batch_size = targets.size(0)

                with torch.amp.autocast(device_type=self.device.type, dtype=torch.float16, enabled=self.use_amp):
                    logits = self.model(inputs)
                    loss = self.criterion(logits, targets)

                total_loss += loss.item() * batch_size
                preds = logits.argmax(dim=-1)
                total_correct += (preds == targets).sum().item()
                total_samples += batch_size

        avg_loss = total_loss / total_samples
        avg_acc = total_correct / total_samples
        return avg_loss, avg_acc

    def save_checkpoint_atomic(self, filename: str, is_best: bool = False) -> str:
        """
        Writes checkpoint state atomically to disk using a temporary file and POSIX fsync.
        Prevents corrupted/partial checkpoint files upon spot preemption or power loss.
        """
        final_path = os.path.join(self.config.checkpoint_dir, filename)
        tmp_dir = self.config.checkpoint_dir
        
        state = {
            "epoch": self.global_step,
            "model_state_dict": self.model.state_dict(),
            "optimizer_state_dict": self.optimizer.state_dict(),
            "scaler_state_dict": self.scaler.state_dict(),
            "best_val_loss": self.best_val_loss,
            "config": dataclasses.asdict(self.config)
        }
        if self.scheduler is not None:
            state["scheduler_state_dict"] = self.scheduler.state_dict()

        # Write to temporary file in same directory (guarantees same filesystem for atomic rename)
        fd, tmp_path = tempfile.mkstemp(dir=tmp_dir, prefix=".chk_", suffix=".tmp")
        try:
            with open(tmp_path, "wb") as f:
                torch.save(state, f)
                f.flush()
                os.fsync(f.fileno())  # Force OS to write disk cache to physical media
            os.close(fd)
            # Atomic file rename (POSIX replaces target atomically)
            os.replace(tmp_path, final_path)
        except Exception as e:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)
            raise IOError(f"Failed to atomically write checkpoint: {e}")

        if is_best:
            best_path = os.path.join(self.config.checkpoint_dir, "best_model.pt")
            # Create atomic copy for best model
            if sys.platform == "win32":
                import shutil
                shutil.copyfile(final_path, best_path)
            else:
                os.replace(os.path.abspath(final_path), os.path.abspath(best_path))

        return final_path

    def fit(self) -> None:
        print(f"Starting training pipeline on device [{self.device}] with AMP={self.use_amp}...")
        for epoch in range(self.config.num_epochs):
            train_loss = self.train_epoch(epoch)
            val_loss, val_acc = self.evaluate()
            print(f"Validation Loss: {val_loss:.4f} | Validation Accuracy: {val_acc * 100:.2f}%")

            # Check for best model
            is_best = False
            if val_loss < (self.best_val_loss - self.config.early_stopping_min_delta):
                self.best_val_loss = val_loss
                self.patience_counter = 0
                is_best = True
                print(f"★ New best validation loss achieved: {val_loss:.4f}")
            else:
                self.patience_counter += 1

            # Save Checkpoint
            if (epoch + 1) % self.config.checkpoint_interval_epochs == 0 or is_best:
                saved_file = self.save_checkpoint_atomic(f"checkpoint_epoch_{epoch+1}.pt", is_best=is_best)
                print(f"Checkpoint saved: {saved_file}")

            # Early Stopping Check
            if self.patience_counter >= self.config.early_stopping_patience:
                print(f"Early stopping triggered after {epoch+1} epochs. Best Val Loss: {self.best_val_loss:.4f}")
                break


# ================= Verification Run =================

if __name__ == "__main__":
    from torch.utils.data import TensorDataset

    # Generate synthetic regression/classification dataset
    torch.manual_seed(42)
    N_samples, D_in, D_out = 500, 20, 2
    X = torch.randn(N_samples, D_in)
    Y = torch.randint(0, D_out, (N_samples,))

    train_data = TensorDataset(X[:400], Y[:400])
    val_data = TensorDataset(X[400:], Y[400:])

    t_loader = DataLoader(train_data, batch_size=32, shuffle=True)
    v_loader = DataLoader(val_data, batch_size=32, shuffle=False)

    net = nn.Sequential(
        nn.Linear(D_in, 64),
        nn.ReLU(),
        nn.Linear(64, D_out)
    )
    opt = torch.optim.AdamW(net.parameters(), lr=1e-3, weight_decay=1e-2)
    crit = nn.CrossEntropyLoss()
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=10)

    cfg = TrainerConfig(
        device="cpu",  # CPU for local testing; automatically selects CUDA if available
        mixed_precision=False,
        grad_accum_steps=2,
        max_grad_norm=1.0,
        num_epochs=3,
        checkpoint_dir="./test_checkpoints"
    )

    trainer = ProductionTrainer(net, opt, crit, t_loader, v_loader, scheduler=sched, config=cfg)
    trainer.fit()

    # Clean up test checkpoints
    import shutil
    shutil.rmtree("./test_checkpoints", ignore_errors=True)
    print("\n✓ Production Trainer verified successfully.")
```

---

## Common mistakes and debugging

### 1. Stepping the Scheduler on Skipped Optimizer Steps

> [!pitfall]
> **Calling `scheduler.step()` unconditionally after `scaler.step(optimizer)` desynchronizes the learning rate schedule whenever `GradScaler` skips an overflowed step.** Check `scale_after >= scale_before` before advancing the scheduler, and always call `scaler.unscale_(optimizer)` before `clip_grad_norm_`.

```python
# ❌ FATAL ANTIPATTERN: Unconditional scheduler step
scaler.step(optimizer)
scaler.update()
scheduler.step()  # 💥 BUG: Steps learning rate even when optimizer was skipped due to Inf/NaN!

# ✅ CORRECT ARCHITECTURE: Guard scheduler by verifying scale stability
scale_before = scaler.get_scale()
scaler.step(optimizer)
scaler.update()
scale_after = scaler.get_scale()

# If scale_after < scale_before, an overflow occurred and optimizer was skipped!
if scale_after >= scale_before:
    scheduler.step()
```

### 2. Clipping Gradients Before `scaler.unscale_()`

```python
# ❌ SILENT BUG: Clipping scaled gradients
scaler.scale(loss).backward()
torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0) # Clips S * g!
scaler.step(optimizer)
scaler.update()

# ✅ CORRECT: Unscale first
scaler.scale(loss).backward()
scaler.unscale_(optimizer)  # Converts (S * g) -> g
torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0) # Clips true g
scaler.step(optimizer)
scaler.update()
```

### 3. Accumulating Losses Without Detaching

```python
# ❌ LEAK: Retains autograd DAG graph across the entire epoch
total_loss = 0.0
for x, y in loader:
    loss = criterion(model(x), y)
    total_loss += loss  # Retains full graph in VRAM!

# ✅ CORRECT: Extract scalar float
total_loss += loss.item() * batch_size
```

### 4. Non-Atomic Checkpoint Overwrites

```python
# ❌ CORRUPTION RISK: Direct overwrite
torch.save(checkpoint, "checkpoint_latest.pt")
# If the machine loses power or receives SIGKILL mid-write, the checkpoint is permanently corrupted.

# ✅ CORRECT: Use tempfile and atomic os.replace()
```

---

## 6. Constructed Engineering Scenario

### The \$3,500,000 Foundation Model Silent Corruption: Learning Rate Scheduler Desynchronization from Scaler Inf/NaN Skips

> [!NOTE]
> **Constructed Engineering Scenario:** This is a hypothetical failure scenario constructed to illustrate a real engineering failure mechanism. Any system names, timelines, and cost or impact figures are illustrative estimates (based on assumed cluster rates, traffic, or transaction volumes) rather than a documented historical incident.

#### Incident Profile
- **Model:** 40-billion parameter dense decoder-only Transformer.
- **Hardware:** 128 nodes (1,024 NVIDIA A100 80GB GPUs) deployed on AWS EC2 across a multi-rack InfiniBand fabric.
- **Compute Investment:** \$3,500,000 in dedicated cloud compute over 28 continuous days.
- **Symptom:** At Step 140,000 (Day 22), training loss abruptly exploded from $1.82$ to $\text{NaN}$. Model weights diverged irreparably, rendering 3 weeks of training invalid.

```
Timeline of Outage:
+-----------------------------------------------------------------------------------------+
| Day 00 - Pretraining launched with Warmup-Decay Cosine Schedule (5,000 warmup steps)    |
| Day 02 - Loss scaling encounters minor FP16 activation spikes; scaler backs off scale   |
| Day 10 - Loss continues to decrease; evaluation metrics look nominally healthy          |
| Day 22 - Sudden gradient explosion at Step 140,000; all attention projections turn NaN  |
| Day 23 - Recovery attempted from Step 130,000 checkpoint; explodes again at Step 134,000|
| Day 25 - Comprehensive post-mortem initiated; telemetry reveals LR scheduler misalignment|
+-----------------------------------------------------------------------------------------+
```

#### Root Cause Analysis

The pretraining code utilized `torch.amp.GradScaler` for FP16 training alongside a custom Warmup-Cosine learning rate scheduler. The training step implementation contained an innocent ordering bug:

```python
# train_step.py (Incident Release)
scaler.scale(loss).backward()
scaler.unscale_(optimizer)
torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)

scaler.step(optimizer)  # If gradients contain Inf/NaN, step is skipped!
scaler.update()
scheduler.step()        # ❌ BUG: Scheduler stepped EVERY batch regardless of skip!
```

During the initial 5,000 warmup steps, floating-point activations occasionally experienced minor underflow/overflow spikes. The `GradScaler` caught these spikes and appropriately skipped the optimizer step for 1,420 micro-batches while adjusting scale factor $S$.

However, because `scheduler.step()` was invoked unconditionally:
1. The learning rate scheduler advanced through its entire 5,000-step warmup phase after only 3,580 actual optimizer updates!
2. The optimizer's first- and second-order AdamW moments ($m_t$ and $v_t$) were updated significantly fewer times than assumed by the schedule.
3. Crucially, when the training entered the maximum learning rate plateau ($\eta_{\max} = 3 \times 10^{-4}$), the weights were still in an under-initialized, mathematically fragile state.
4. Latent parameter instability accumulated until Step 140,000, where an attention projection weight encountered an irrecoverable condition, driving gradients to $\infty$ across all 1,024 GPUs.

#### Architectural Remediation & Prevention

1. **Strict Conditional Scheduler Advancement:**
   
   ```python
   # ✅ FIXED STEP EXECUTION
   scale_before = scaler.get_scale()
   scaler.step(optimizer)
   scaler.update()
   
   # Advance scheduler ONLY when optimizer successfully applied gradients
   if scaler.get_scale() >= scale_before:
       scheduler.step()
   ```

2. **Transition from FP16 to BF16 (Bfloat16):**
   Upgraded the training cluster to modern BF16 mixed precision. Because BF16 shares the exact same 8-bit dynamic range exponent as single-precision FP32, it does **not** suffer from gradient underflow, completely eliminating the need for `GradScaler` and its associated skip mechanics.

---

## Interview practice

### Question 1: Explain why `optimizer.zero_grad(set_to_none=True)` improves performance and lowers peak VRAM usage compared to `zero_grad()`.

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
By default, `optimizer.zero_grad()` iterates over every parameter tensor $p \in \Theta$ and invokes `p.grad.zero_()`. 
1. **Kernel Overhead & Bandwidth:** Calling `zero_()` executes an asynchronous CUDA memset/fill kernel across all parameter tensors in memory. For a 10-billion parameter model, this requires reading and writing 40 GB of floating-point data across the GPU memory bus solely to write zeros.
2. **Memory Retention:** The physical memory pages backing `p.grad` remain allocated in GPU VRAM during the subsequent forward pass.
3. **AccumulateGrad Execution:** During backpropagation, when an `AccumulateGrad` node in autograd calculates $\delta$, it must execute a read-modify-write addition kernel: $p.\text{grad} = p.\text{grad} + \delta$.

When using `set_to_none=True`:
1. PyTorch drops the reference to `p.grad` entirely by setting the pointer to `nullptr` in C++.
2. **Zero Kernels Eliminated:** No CUDA memset kernels are launched; CPU and GPU cycle overhead drops to zero.
3. **Lower Peak VRAM:** The PyTorch C++ caching allocator reclaims the memory pages previously occupied by `p.grad`. During the forward pass, intermediate activation tensors can dynamically reuse these exact physical memory pages.
4. **Direct Assignment:** During backpropagation, `AccumulateGrad` detects that `!p.grad` and performs a direct memory assignment ($p.\text{grad} = \delta$) rather than an addition kernel, saving 50% of memory bandwidth during leaf gradient accumulation.

</details>

---

### Question 2: Walk through the exact mathematics and failure condition of `torch.amp.GradScaler`. What happens if you clip gradients before `scaler.unscale_(optimizer)`?

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
`GradScaler` addresses IEEE 754 float16 dynamic range limitations. In FP16, the exponent is 5 bits with bias 15, meaning numbers smaller than $2^{-24} \approx 5.96 \times 10^{-8}$ underflow to zero.

To prevent this, the loss is scaled by $S \in \mathbb{R}^+$:

$$\mathcal{L}_{\text{scaled}} = S \cdot \mathcal{L} \implies \nabla_\theta \mathcal{L}_{\text{scaled}} = S \cdot \nabla_\theta \mathcal{L}$$

To clip gradients correctly, the $L_2$ norm must be computed on the true gradients $\nabla_\theta \mathcal{L}$:

$$\|g\|_2 = \sqrt{\sum_{\theta} \|\nabla_\theta \mathcal{L}\|_2^2}$$

If an engineer mistakenly calls `clip_grad_norm_` **before** `scaler.unscale_(optimizer)`:
1. The clipping function computes the norm of the **scaled** gradients $g_{\text{scaled}} = S \cdot g$:
   
   $$\|g_{\text{scaled}}\|_2 = \sqrt{\sum_\theta \|S \cdot g_\theta\|_2^2} = S \cdot \|g\|_2$$

2. Since $S$ typically equals $65,536$, $\|g_{\text{scaled}}\|_2$ will be orders of magnitude larger than `max_norm` (e.g., $1.0$).
3. The clipping coefficient becomes:
   
   $$\alpha = \frac{\text{max\_norm}}{\|g_{\text{scaled}}\|_2} = \frac{\text{max\_norm}}{S \cdot \|g\|_2}$$

4. PyTorch multiplies the scaled gradients by $\alpha$:
   
   $$g_{\text{clipped\_scaled}} = g_{\text{scaled}} \cdot \alpha = (S \cdot g) \cdot \frac{\text{max\_norm}}{S \cdot \|g\|_2} = g \cdot \frac{\text{max\_norm}}{\|g\|_2}$$

5. Subsequently, when `scaler.step(optimizer)` runs, the scaler unscales the gradients by dividing by $S$:
   
   $$g_{\text{final}} = \frac{g_{\text{clipped\_scaled}}}{S} = \frac{g}{S} \cdot \frac{\text{max\_norm}}{\|g\|_2}$$

6. **The Failure Mode:** The true gradients are accidentally divided by $S \approx 65,536$! The effective gradient updates become microscopic ($10^{-5}$ of their intended value), freezing the model weights and stalling training completely.

</details>

---

### Question 3: What is the architectural difference between `torch.no_grad()` and `torch.inference_mode()`? Why is `inference_mode()` preferred for production inference?

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
Both context managers suppress the construction of the dynamic Directed Acyclic Graph (DAG) during the forward pass, but they operate at fundamentally different levels of the PyTorch C++ engine (`c10` / `torch::autograd`):

1. **`torch.no_grad()`:**
   - Disables gradient computation by setting `GradMode::is_enabled() = false`.
   - **Maintains Tensor Metadata Tracking:** PyTorch still increments the atomic version counter (`_version`) on in-place mutations and tracks tensor view relationships.
   - Tensors created inside `torch.no_grad()` can later be used inside a `requires_grad=True` context without runtime assertions.
2. **`torch.inference_mode()`:**
   - Disables autograd completely AND turns off view tracking and version counter increments (`InferenceMode::is_enabled() = true`).
   - Tensors created inside `inference_mode` are flagged as special lightweight inference tensors.
   - Because version tracking is disabled, C++ kernel dispatch latency is significantly reduced.
   - Any attempt to use an inference tensor in a subsequent autograd recording context throws a compile-time/runtime error.
   - **Production Advantage:** `inference_mode()` provides measurable throughput gains (5-15% lower CPU overhead) in low-latency microservices where thousands of inference calls execute per second.

</details>

---

### Question 4: In distributed spot-instance training, how do you guarantee zero checkpoint corruption upon sudden SIGTERM / SIGKILL preemption signals?

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
Guaranteeing zero checkpoint corruption requires adhering to the **Atomic Write and Sync Protocol**:

1. **Non-Atomic Flaw:** Directly executing `torch.save(state, "checkpoint.pt")` opens a file handle and streams serialized binary data over several seconds. If a spot preemption signal (`SIGTERM` with a 30-second termination notice) or power failure occurs mid-write, the file is left truncated. The previous valid checkpoint is destroyed, and the new checkpoint cannot be unpickled.
2. **The Atomic POSIX Protocol:**
   - **Same Filesystem Temporary Allocation:** Create a unique temporary file (`tempfile.mkstemp`) located in the **exact same directory/mount** as the destination checkpoint. This ensures the temporary file and target file reside on the same filesystem inode table.
   - **Flush and `os.fsync`:** Write all serialized bytes to the temporary file. Call `f.flush()` followed by `os.fsync(f.fileno())`. `fsync` forces the operating system kernel to flush its dirty page cache directly to physical NVMe/EBS storage blocks, ensuring persistence.
   - **Atomic Directory Entry Replacement (`os.replace`):** Execute `os.replace(tmp_path, target_path)`. Under POSIX standards, `rename()` / `os.replace()` is an atomic filesystem operation. The directory entry for `"checkpoint.pt"` flips instantaneously from the old inode to the new inode.
   - If preemption occurs before `os.replace`, the old checkpoint remains 100% pristine and uncorrupted. If it occurs after, the new checkpoint is 100% complete.

</details>

---

### Question 5: Why is gradient accumulation mathematically equivalent to a larger batch size, and why must the loss be divided by the accumulation steps $K$ before `loss.backward()`?

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
Gradient descent updates parameters via the gradient of the mean loss across a global batch of size $M$:

$$\mathcal{L}(\theta) = \frac{1}{M} \sum_{i=1}^M \ell(x_i, y_i; \theta) \implies \nabla_\theta \mathcal{L}(\theta) = \frac{1}{M} \sum_{i=1}^M \nabla_\theta \ell(x_i, y_i; \theta)$$

Suppose GPU physical memory only fits micro-batches of size $B = \frac{M}{K}$. The total dataset batch is partitioned into $K$ disjoint chunks $\mathcal{B}_1, \mathcal{B}_2, \dots, \mathcal{B}_K$.
The mean loss over a single micro-batch $k$ is:

$$\mathcal{L}_k(\theta) = \frac{1}{B} \sum_{j \in \mathcal{B}_k} \ell(x_j, y_j; \theta)$$

Notice that:

$$\mathcal{L}(\theta) = \frac{1}{K \cdot B} \sum_{k=1}^K \sum_{j \in \mathcal{B}_k} \ell(x_j, y_j; \theta) = \frac{1}{K} \sum_{k=1}^K \left( \frac{1}{B} \sum_{j \in \mathcal{B}_k} \ell(x_j, y_j; \theta) \right) = \frac{1}{K} \sum_{k=1}^K \mathcal{L}_k(\theta)$$

Taking the gradient w.r.t. parameters $\theta$:

$$\nabla_\theta \mathcal{L}(\theta) = \sum_{k=1}^K \nabla_\theta \left( \frac{\mathcal{L}_k(\theta)}{K} \right)$$

Because PyTorch's autograd engine **accumulates gradients by addition** (`p.grad += incoming_grad`) on every invocation of `backward()`, calling `(loss / K).backward()` across $K$ consecutive steps mathematically sums $\frac{1}{K} \nabla_\theta \mathcal{L}_k(\theta)$.
When `optimizer.step()` is invoked on the $K$-th step, the accumulated gradient in `p.grad` equals the exact mathematical gradient of the full global batch size $M$.
If you fail to divide by $K$, the accumulated gradient will be $K$ times larger than intended, effectively multiplying the learning rate by $K$ and destabilizing training.

</details>

---

> [!cheatsheet] Production PyTorch Training & Eval Loop — Master Cheat Sheet
> ### 1. Exact AMP + Accumulation Step Order
> 1. `loss = criterion(model(x), y) / accum_steps` inside `torch.amp.autocast(...)`
> 2. `scaler.scale(loss).backward()`
> 3. On step `% accum_steps == 0`: `scaler.unscale_(optimizer)` -> `clip_grad_norm_` -> `scale_before = scaler.get_scale()` -> `scaler.step(optimizer)` -> `scaler.update()` -> if `scaler.get_scale() >= scale_before`: `scheduler.step()` -> `optimizer.zero_grad(set_to_none=True)`
>
> ### 2. Evaluation & Checkpointing Checklist
> - [ ] Wrap evaluation in `model.eval()` and `with torch.inference_mode():` (restore `model.train()` afterward)
> - [ ] Accumulate `loss.item() * batch_size`, never raw `loss` tensors
> - [ ] Save `model`, `optimizer`, `scheduler`, `scaler`, `epoch/step`, and RNG states atomically via temp file + `os.replace()`
> - [ ] Use `bfloat16` on Ampere/Hopper GPUs when supported to eliminate FP16 `GradScaler` overhead

## Check your understanding

### Try It Live (Browser Python)

Run this pure-Python state machine simulating $K$-step gradient accumulation, dynamic `GradScaler` overflow detection, and overflow-guarded LR scheduler stepping:

```python
class MockGradScaler:
    def __init__(self, init_scale=65536.0):
        self.scale_val = init_scale
        self.found_inf = False

    def scale(self, loss):
        return loss * self.scale_val

    def unscale(self, grad):
        g = grad / self.scale_val
        self.found_inf = (abs(g) > 100.0)
        return g

    def step_and_update(self):
        before = self.scale_val
        if self.found_inf:
            self.scale_val *= 0.5
            skipped = True
        else:
            skipped = False
        return before, self.scale_val, skipped

scaler = MockGradScaler()
accum_steps = 2
lr_step = 0
micro_losses = [0.8, 0.6, 500.0, 0.7, 0.5, 0.4]  # step 2 simulates an overflow spike

accum_grad = 0.0
for idx, raw_loss in enumerate(micro_losses, 1):
    scaled_loss = scaler.scale(raw_loss / accum_steps)
    accum_grad += scaled_loss * 2.0  # simulated backward
    if idx % accum_steps == 0:
        true_grad = scaler.unscale(accum_grad)
        before, after, skipped = scaler.step_and_update()
        if after >= before:
            lr_step += 1
        print(f"micro={idx} | true_grad={true_grad:6.2f} | skipped={str(skipped):5s} | scale={after:7.1f} | lr_step={lr_step}")
        accum_grad = 0.0
```

---

### Quick Interview Checks

> [!interview]
> **Why is `optimizer.zero_grad(set_to_none=True)` faster and more memory-efficient than `optimizer.zero_grad()`?**  
> Setting `.grad = None` deallocates gradient buffers instead of launching CUDA kernels to fill them with `0.0f`. During the next `backward()`, PyTorch assigns `p.grad = incoming_grad` directly rather than performing a read-modify-write `p.grad += incoming_grad`, cutting memory footprint and memory-bus traffic.

> [!interview]
> **How do you prevent `scheduler.step()` from advancing when `GradScaler` skips an optimizer step due to `Inf`/`NaN`?**  
> Record `scale_before = scaler.get_scale()` before `scaler.step(optimizer)` and `scaler.update()`. Whenever `GradScaler` detects `Inf` or `NaN` gradients, it skips the optimizer update and halves the scale factor, so `scaler.get_scale() < scale_before`—only call `scheduler.step()` when `scale_after >= scale_before`.

> [!interview]
> **Why is `torch.inference_mode()` preferred over `torch.no_grad()` during validation and serving?**  
> Both disable autograd graph tracking, but `torch.inference_mode()` also disables tensor version-counter tracking and view-tracking metadata overhead, making forward passes slightly faster and leaner for pure evaluation/inference.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Production Training Loop Quiz](/practice/quiz/nn01-08-pytorch-training-eval-loop/).

<details>
<summary><strong>1. Why does FP16 training require `GradScaler` while BF16 typically does not?</strong></summary>

FP16 has only 5 exponent bits (smallest normal $\approx 6.1 \times 10^{-5}$, underflowing below $5.96 \times 10^{-8}$), whereas BF16 has 8 exponent bits matching FP32's full dynamic range ($\approx 10^{-38}$ to $10^{38}$).
</details>

<details>
<summary><strong>2. In $K$-step gradient accumulation, what happens if you call `loss.backward()` without dividing `loss` by $K$?</strong></summary>

Gradients accumulate $K\times$ larger than the true global-batch mean gradient, effectively multiplying the learning rate by $K$.
</details>

<details>
<summary><strong>3. Where must `scaler.unscale_(optimizer)` be called relative to `clip_grad_norm_`?</strong></summary>

Strictly **before** `clip_grad_norm_`, so clipping operates on true unscaled gradients rather than `S * g`.
</details>

<details>
<summary><strong>4. How can you detect in code whether `scaler.step(optimizer)` skipped the update due to gradient overflow?</strong></summary>

Compare `scaler.get_scale()` before and after `scaler.update()`; an overflow halves the scale factor (`scale_after < scale_before`).
</details>

<details>
<summary><strong>5. Why should checkpoints be written to a temporary file and moved via `os.replace()`?</strong></summary>

If a spot instance or node is preempted mid-write, writing directly overwrites the only good checkpoint with a corrupted partial file; `os.replace()` is atomic at the POSIX filesystem level.
</details>

<details>
<summary><strong>6. True or False: Calling `model.eval()` disables autograd gradient computation in PyTorch.</strong></summary>

False: `model.eval()` only switches layer behavior (Dropout, BatchNorm); you still need `with torch.inference_mode():` (or `torch.no_grad()`) to disable autograd graph construction.
</details>

## References

- [PyTorch Automatic Differentiation (	orch.autograd)](https://pytorch.org/docs/stable/autograd.html)
- [He et al. (2015), *Delving Deep into Rectifiers*](https://arxiv.org/abs/1502.01852)
- [Loshchilov & Hutter (2019), *Decoupled Weight Decay Regularization (AdamW)*](https://arxiv.org/abs/1711.05101)

## Summary

- **Memory-Lean Zeroing:** Use `optimizer.zero_grad(set_to_none=True)` to free gradient buffers and avoid read-modify-write overhead.
- **AMP Precision & Scaling:** Prefer BF16 on supported hardware; for FP16, use `GradScaler` with `unscale_` before clipping and guard `scheduler.step()` with `scale_after >= scale_before`.
- **Exact Accumulation:** Divide microbatch loss by `accum_steps` ($K$) so summed gradients match the true global mini-batch gradient.
- **Safe Eval & Checkpoints:** Pair `model.eval()` with `torch.inference_mode()` and `loss.item()`, and save full training state atomically via temp file + `os.replace()`.

---

This module is part of [Track 01: Optimization, Regularization & PyTorch](../README.md).
