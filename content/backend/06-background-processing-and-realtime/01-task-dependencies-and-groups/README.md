# Module 01: Task Dependencies and Groups

<!-- hero: hld -->
**Track 06: Background Processing & Realtime · Lesson 2 of 16** · Prerequisites: [00-task-queues-fundamentals](../00-task-queues-fundamentals/README.md)

> [!sixty]
> 1. **Model workflows as explicit DAGs at enqueue time.** Use Chains, Groups, and Chords rather than calling `.delay()` from inside running workers, which creates untraceable, unrecoverable pipelines.
> 2. **Chains execute sequentially and pipe results.** In `A | B | C`, step `N`'s return value is passed to step `N+1`, and a failure in step `N` aborts all downstream steps.
> 3. **Groups fan out in parallel; Chords add a barrier callback.** A Group runs tasks concurrently without a join step, while a Chord waits for every header task to succeed before invoking a single callback with all results.
> 4. **Use `.si()` when a step should ignore upstream output.** Mutable signatures (`.s()`) prepend the previous task's return value as the first argument; immutable signatures (`.si()`) prevent `TypeError` argument-count crashes.
> 5. **Chords require an active result backend.** The barrier counter lives in the result backend—disabling results (`task_ignore_result=True`) causes Chords to hang forever.

## Roadmap

Single background tasks cover simple fire-and-forget jobs, but real workflows—like charging a card, reserving multiple warehouse items in parallel, and generating a shipping label—require explicit coordination. This lesson shows how to compose deterministic task graphs without blocking workers or losing failure visibility.

After this lecture you will be able to:
- Choose between **Chains** (sequential), **Groups** (parallel fan-out), and **Chords** (fan-out + barrier synchronization) for multi-step workflows.
- Explain why nested `.delay()` calls inside workers break error handling and compensation, and replace them with declarative DAGs + `.on_error()` callbacks.
- Distinguish mutable signatures (`.s()`) from immutable signatures (`.si()`) to avoid argument-prepending bugs in chains.
- Diagnose Chord deadlocks caused by disabled result backends or unhandled exceptions in header tasks.

> [!key]
> Declare multi-step background workflows upfront as Chains, Groups, and Chords backed by a persistent result store so failures abort cleanly, trigger compensation, and never strand partial state.

Real-world background workflows rarely consist of a solitary, independent task. Fulfilling an order demands charging the customer's card, verifying and reserving warehouse inventory, generating a compliant shipping label, and dispatching a confirmation receipt. Each step depends strictly on the successful completion and output of the preceding step—you cannot print a tracking number that has not yet been generated. Conversely, transcoding an uploaded video into five discrete bitrates or rendering six thumbnail dimensions are embarrassingly parallel operations that should fan out simultaneously and aggregate before signaling completion.

> [!TIP]
> **The Golden Rule:** Model multi-step background workflows as explicit Directed Acyclic Graphs (DAGs)—using Chains, Groups, and Chords—declared at enqueue time. Never trigger uncoordinated nested task invocations from inside running workers.

---

## 1. Visual Mental Models

### Workflow Topologies: Chains, Groups, and Chords

Background task engines provide three foundational primitives to orchestrate complex execution graphs without blocking worker threads:

#### 1. Chain (Sequential Pipe: `f(g(x))`)

```mermaid
flowchart LR
    C1["A: Charge Card"] --> C2["B: Reserve Stock"] --> C3["C: Print Label"]

    classDef chain fill:#e3f2fd,stroke:#1565c0,stroke-width:2px;
    class C1,C2,C3 chain;
```

#### 2. Group (Fan-Out Parallel)

```mermaid
flowchart LR
    G0["Source Image"] -.-> G1["Worker 1: 64x64"]
    G0 -.-> G2["Worker 2: 256x256"]
    G0 -.-> G3["Worker 3: 1024x1024"]

    classDef group fill:#f3e5f5,stroke:#7b1fa2,stroke-width:2px;
    class G0,G1,G2,G3 group;
```

#### 3. Chord (Fan-Out + Barrier Synchronization)

```mermaid
flowchart TD
    CH_IN["Order Items [1, 2, 3]"] --> CH1["Item 1"] & CH2["Item 2"] & CH3["Item 3"]
    CH1 & CH2 & CH3 --> BARRIER{{"Barrier Sync (Wait All)"}}
    BARRIER -->|"[true, true, true]"| CH_BODY["Callback: Finalize Order"]

    classDef chord fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px;
    class CH_IN,CH1,CH2,CH3,BARRIER,CH_BODY chord;
```

### Complete Order Fulfillment Pipeline DAG

> [!model]
> Think of **Chain, Group, and Chord** like a **relay race, a sprint heat, and a triathlon relay**: a Chain passes a baton from runner to runner (`f(g(x))`); a Group starts all sprinters at once with no shared finish action; a Chord sends out multiple swimmers simultaneously and only starts the final cyclist once *every* swimmer touches the wall.

> [!pitfall]
> **Triggering `.delay()` inside a worker or forgetting `.si()` in a Chain.** Calling `next_task.delay()` inside a running worker hides the dependency from the orchestrator, so if the second task OOM-crashes, no compensation runs. Similarly, forgetting `.si()` on a downstream task that doesn't accept the prior task's return value triggers `TypeError` at runtime.

An industrial workflow combining Chains, Groups, and Chords into a cohesive orchestration graph:

```mermaid
sequenceDiagram
    actor API
    participant Broker
    participant Workers

    API->>Broker: Enqueue Order #8042 DAG
    Broker->>Workers: 1. charge_card()
    Workers-->>Broker: AUTH_891
    Broker->>Workers: 2. reserve(item_A..C) [Parallel]
    Workers-->>Broker: reserved
    Broker->>Workers: 3. generate_manifest()
    Workers-->>Broker: TRK_9921
    Broker->>Workers: 4. send_confirmation()
    Workers-->>Broker: sent
```

---

## 2. Structured Reference Grids

### Workflow Coordination Primitives Comparison

| Pattern | Execution Order | Concurrency | Result Propagation | Fault Tolerance Behavior |
| :--- | :--- | :--- | :--- | :--- |
| **Chain** (`A \| B \| C`) | Strict Sequential | Serial (1 worker at a time) | Output of task $N$ is prepended as first parameter to task $N+1$ | If step $N$ fails, all downstream steps ($N+1 \dots$) are aborted immediately |
| **Group** (`group([A, B, C])`) | Concurrent / Unordered | Parallel (Bounded only by worker pool) | Collects results into an ordered array matching the task input order | Individual task failures do not abort sibling tasks |
| **Chord** (`chord([A, B, C])(D)`) | Parallel Fan-out + Barrier Sync | Parallel Header, Serial Callback | Returns a list of all header results to callback task $D$ as its argument | If any header task fails, the callback $D$ is cancelled and never executed |

### Signature Mutability Reference

| Signature Type | Syntax | Behavior in Chains | Use Case |
| :--- | :--- | :--- | :--- |
| **Mutable Signature** | `task.s(arg1, arg2)` | Prepends previous step's output: `task(previous_result, arg1, arg2)` | Piping transformations (e.g., `download -> convert -> upload`) |
| **Immutable Signature** | `task.si(arg1, arg2)` | Ignores previous output entirely; executes strictly with `task(arg1, arg2)` | Side-effects and signaling (e.g., `refresh_cache.si(user_id)`) |

---

## 3. Production War Story

### The Phantom Inventory Leak & The Nested `.delay()` Anti-Pattern

#### The Incident
An online ticketing platform launched sales for a high-demand festival. Thirty minutes in, monitoring detected that 1,200 payment authorizations succeeded, but 480 customers received error screens. More critically, the database indicated that all 1,200 tickets had been reserved, locking out remaining seats while leaving 480 transactions stranded in limbo.

```mermaid
sequenceDiagram
    participant W1 as W1 (Charge)
    participant W2 as W2 (Reserve)
    participant W3 as W3 (Ticket)

    Note over W1: API triggers charge_card -> $250 ACKed
    W1->>W2: reserve_seat(order_id)
    Note over W2: OOM crash! Message lost
    Note over W1,W3: W3 never called, user charged, no ticket!
```

#### The Root Cause
The original engineering team implemented workflow dependencies by having running tasks trigger subsequent tasks manually:
```python
@app.task
def charge_card(order_id):
    result = stripe.charge(...)
    reserve_seat.delay(order_id, result.id) # Anti-pattern: Nested manual invocation
    return result.id
```
When `Worker 2` crashed due to an out-of-memory error while processing `reserve_seat`, `charge_card` had already acknowledged its own completion. Because there was no orchestrator tracking the pipeline as a unified DAG, no error callback was triggered, no refund compensation executed, and the system had no handle to retry the failed step.

#### The Verified Production Fix
1. Refactored the nested invocation into an explicit Celery **Chain** with an attached error errback (`link_error`):
   ```python
   workflow = (
       charge_card.s(order_id) |
       reserve_seat.s(order_id) |
       generate_ticket.s(order_id)
   ).on_error(handle_pipeline_failure.s(order_id))
   ```
2. If `reserve_seat` fails, `handle_pipeline_failure` executes automatically, issuing a refund and releasing the inventory hold safely.

---

## 4. Multi-Language Production Implementations

### Go (Fan-Out / Fan-In with Worker Pool & ErrGroup)

```go
package main

import (
	"context"
	"fmt"
	"log"
	"sync"
	"time"

	"golang.org/x/sync/errgroup"
)

type ProcessedItem struct {
	ItemID int64
	Status string
}

// OrderWorkflow coordinates sequential and fan-out background tasks
type OrderWorkflow struct {
	OrderID int64
	Items   []int64
}

func (w *OrderWorkflow) Execute(ctx context.Context) error {
	log.Printf("[Workflow %d] Starting payment authorization...", w.OrderID)
	if err := w.chargeCard(ctx); err != nil {
		return fmt.Errorf("payment failed: %w", err)
	}

	log.Printf("[Workflow %d] Fanning out inventory reservations (Chord Header)...", w.OrderID)
	reservations, err := w.reserveInventoryParallel(ctx)
	if err != nil {
		w.compensatePayment(ctx) // Rollback on failure
		return fmt.Errorf("inventory reservation failed: %w", err)
	}

	log.Printf("[Workflow %d] Executing Chord Barrier Callback with %d items...", w.OrderID, len(reservations))
	if err := w.generateShipment(ctx, reservations); err != nil {
		return fmt.Errorf("shipping generation failed: %w", err)
	}

	log.Printf("[Workflow %d] Pipeline completed successfully.", w.OrderID)
	return nil
}

func (w *OrderWorkflow) chargeCard(ctx context.Context) error {
	time.Sleep(100 * time.Millisecond)
	return nil
}

func (w *OrderWorkflow) reserveInventoryParallel(ctx context.Context) ([]ProcessedItem, error) {
	g, ctx := errgroup.WithContext(ctx)
	results := make([]ProcessedItem, len(w.Items))

	for i, itemID := range w.Items {
		idx := i
		id := itemID
		g.Go(func() error {
			// Simulate inventory reservation service call
			time.Sleep(80 * time.Millisecond)
			results[idx] = ProcessedItem{ItemID: id, Status: "RESERVED"}
			return nil
		})
	}

	if err := g.Wait(); err != nil {
		return nil, err
	}
	return results, nil
}

func (w *OrderWorkflow) generateShipment(ctx context.Context, items []ProcessedItem) error {
	time.Sleep(120 * time.Millisecond)
	return nil
}

func (w *OrderWorkflow) compensatePayment(ctx context.Context) {
	log.Printf("[Workflow %d] COMPENSATION: Issuing refund for failed order.", w.OrderID)
}
```

---

### Node.js / TypeScript (`BullMQ` FlowProducer Parent-Child DAGs)

```typescript
import { FlowProducer, Worker, Job } from 'bullmq';
import IORedis from 'ioredis';

const connection = new IORedis('redis://127.0.0.1:6379', { maxRetriesPerRequest: null });
const flowProducer = new FlowProducer({ connection });

export async function createOrderProcessingFlow(orderId: number, items: number[]) {
  // BullMQ executes bottom-up: Children (parallel tasks) run first,
  // then the parent (barrier callback) executes with children results.
  const flow = await flowProducer.add({
    name: 'generate-shipping-manifest',
    queueName: 'shipping-queue',
    data: { orderId },
    children: items.map((itemId) => ({
      name: 'reserve-inventory-item',
      queueName: 'inventory-queue',
      data: { orderId, itemId },
      opts: { attempts: 3, backoff: { type: 'exponential', delay: 1000 } },
    })),
  });

  return flow.job.id;
}

// 1. Worker for Children (Fan-out parallel tasks)
export const inventoryWorker = new Worker(
  'inventory-queue',
  async (job: Job) => {
    const { orderId, itemId } = job.data;
    console.log(`[Inventory] Reserving item ${itemId} for order ${orderId}`);
    return { itemId, status: 'RESERVED' };
  },
  { connection, concurrency: 5 }
);

// 2. Worker for Parent (Chord Callback Barrier)
export const shippingWorker = new Worker(
  'shipping-queue',
  async (job: Job) => {
    const childrenValues = await job.getChildrenValues();
    console.log(`[Shipping] All items reserved:`, childrenValues);
    console.log(`[Shipping] Generating label for order ${job.data.orderId}`);
    return { trackingNumber: `TRK-${job.data.orderId}-XYZ` };
  },
  { connection }
);
```

---

### Python (`Celery` Canvas: Chains, Groups, and Chords)

```python
from celery import Celery, chain, group, chord

app = Celery(
    'workflow_app',
    broker='redis://127.0.0.1:6379/0',
    backend='redis://127.0.0.1:6379/1',
)

@app.task
def charge_payment(order_id: int, amount: float) -> dict:
    print(f"[Payment] Charging ${amount} for order {order_id}")
    return {"order_id": order_id, "auth_code": "AUTH_90124", "amount": amount}

@app.task
def reserve_item(item_id: int, order_id: int) -> dict:
    print(f"[Inventory] Reserved item {item_id} for order {order_id}")
    return {"item_id": item_id, "reserved": True}

@app.task
def generate_shipping_label(inventory_results: list, order_id: int) -> str:
    print(f"[Shipping] Aggregating {len(inventory_results)} inventory items for order {order_id}")
    return f"TRK_USPS_{order_id}_99218"

@app.task
def notify_customer(tracking_number: str, order_id: int) -> bool:
    print(f"[Notification] Dispatched email for order {order_id} with tracking {tracking_number}")
    return True

@app.task
def handle_workflow_failure(request, exc, traceback, order_id: int):
    print(f"[Alert] Order {order_id} failed with error: {exc}. Triggering refund compensation.")

def dispatch_order_pipeline(order_id: int, amount: float, items: list[int]):
    """
    Constructs an industrial DAG:
    1. Sequential step: charge_payment
    2. Parallel chord header: reserve_item for each SKU
    3. Chord barrier callback: generate_shipping_label
    4. Sequential step: notify_customer
    """
    inventory_group = group(reserve_item.s(item_id, order_id) for item_id in items)
    
    # Chord: Run inventory_group in parallel, pass aggregated list to generate_shipping_label
    shipping_chord = chord(inventory_group, generate_shipping_label.s(order_id))

    # Pipeline: Charge -> Chord(Inventory -> Shipping) -> Notify
    pipeline = chain(
        charge_payment.s(order_id, amount),
        # Using immutable signature or passing parameters through
        shipping_chord,
        notify_customer.s(order_id)
    ).on_error(handle_workflow_failure.s(order_id))

    return pipeline.apply_async()
```

---

## 5. Practical Hands-On Verification

### 1. Trigger the Multi-Step Workflow via HTTP

```bash
curl.exe -i -X POST http://localhost:8000/api/v1/orders/8042/process \
  -H "Content-Type: application/json" \
  -d '{"amount": 199.50, "items": [101, 102, 103]}'
```

**Output:**
```http
HTTP/1.1 202 Accepted
Content-Type: application/json
Date: Mon, 09 Nov 2026 15:40:10 GMT
Content-Length: 132

{
  "workflow_id": "flow_8042_d9a1f2",
  "status": "PROCESSING",
  "topology": "Chain(Charge -> Chord(Inventory[3] -> Shipping) -> Notify)"
}
```

### 2. Inspect Active Pipeline State via Celery CLI

Verify running tasks and chord barrier state:

```bash
celery -A workflow_app inspect active
```

**Output:**
```json
{
  "celery@worker-node-1": [
    {
      "id": "c71a3964-b03a-4e56-b0c4-9842f2b38042",
      "name": "reserve_item",
      "args": [101, 8042],
      "kwargs": {}
    }
  ],
  "celery@worker-node-2": [
    {
      "id": "e81b4912-c14b-5f67-c1d5-0953a3c49153",
      "name": "reserve_item",
      "args": [102, 8042],
      "kwargs": {}
    }
  ]
}
```

---

## 6. Operational Validation Checkpoints

<details>
<summary><strong>Checkpoint 1: The Accidental Argument Prepend Bug (`.s()` vs `.si()`)</strong></summary>

**Scenario:** A developer builds a chain to update an order after processing:
```python
workflow = charge_card.s(order_id) | send_receipt.s(customer_email)
```
`charge_card` returns a string transaction ID `"TX_8921"`. When the worker executes `send_receipt`, it crashes with `TypeError: send_receipt() takes 1 positional argument but 2 were given`. What happened, and how do you resolve it?

*Explanation:*
By default, signatures in a Celery chain are **mutable (`.s()`)**. The return value of `charge_card` (`"TX_8921"`) was automatically prepended as the first argument, causing Python to call `send_receipt("TX_8921", customer_email)`.
**The Fix:** Use an **immutable signature (`.si()`)** when a task does not need or accept the upstream task's output:
```python
workflow = charge_card.s(order_id) | send_receipt.si(customer_email)
```
</details>

<details>
<summary><strong>Checkpoint 2: Chord Deadlocks with Missing Result Backends</strong></summary>

**Scenario:** A backend service switches from Redis to an in-memory or disabled result backend (`task_ignore_result = True`) to save memory. Simple single tasks continue working, but all `chord(...)` workflows hang indefinitely and never trigger their callback tasks. Why?

*Explanation:*
A **Chord** relies directly on the result backend to implement its barrier synchronization counter. As each task in the chord header finishes, it atomically updates a counter in the backend. When the counter reaches zero, the broker enqueues the callback. If the result backend is disabled or misconfigured, completion events are discarded, the barrier never clears, and the callback deadlocks indefinitely.
</details>

<details>
<summary><strong>Checkpoint 3: Sibling Failure in Chords vs. Independent Groups</strong></summary>

**Scenario:** You fan out a chord with 10 tasks to validate documents. 9 tasks complete successfully, but 1 task raises an unhandled validation exception. Does the chord callback execute with the 9 successful results?

*Explanation:*
No. In a standard Chord, if any header task raises an unhandled exception, the entire chord is considered failed; the barrier will **not** trigger the callback body task. To collect partial results, header tasks must handle their exceptions internally and return a structured failure result (e.g., `{"status": "ERROR", "reason": "invalid_format"}`) rather than raising, or you must inspect the individual group results directly.
</details>

---

> [!cheatsheet] Task Dependencies & Groups — Master Cheat Sheet
> ### 1. Orchestration Primitives
> - **Chain (`A | B | C`):** Sequential execution; `A`'s output pipes into `B`; failure aborts downstream steps.
> - **Group (`group([A, B, C])`):** Parallel fan-out; sibling failures do not abort other group members.
> - **Chord (`chord(header, callback)`):** Parallel fan-out + barrier sync; callback receives a list of all header results only if *all* header tasks succeed.
>
> ### 2. Signatures & Failure Handling
> - **`.s(args)` (Mutable):** Prepends previous step's return value as first argument.
> - **`.si(args)` (Immutable):** Ignores previous step's return value; safe for side-effect steps.
> - **`.on_error(errback)`:** Attaches compensation logic (e.g., refund on reservation failure).
>
> ### 3. Production Checklist
> - [ ] Never call `.delay()` inside a worker to chain steps—declare the full DAG at enqueue time
> - [ ] Ensure the result backend is enabled whenever using Chords (barrier counter lives there)
> - [ ] Use `.si()` on chain steps that do not consume the preceding task's return value
> - [ ] Return structured error dicts from Chord header tasks if partial results are acceptable

---

## Interview questions

> [!interview]
> **Why is calling `step2.delay()` from inside `step1` an anti-pattern compared to declaring a Chain?**  
> When `step1` manually enqueues `step2` and returns, `step1` sends `ACK` and disappears. There is no unified workflow handle or DAG tracking the pipeline—if `step2` OOM-crashes or exhausts retries, no orchestrator knows to trigger a compensation callback (like refunding a payment) for `step1`. Declaring `step1.s() | step2.s()` with `.on_error()` keeps the entire graph observable and triggers compensation automatically on failure.

> [!interview]
> **You deploy a Chord in Celery and notice simple tasks run fine, but every Chord hangs forever without running its callback. What is the most likely cause?**  
> A Chord requires an active result backend (e.g., Redis) to store its atomic barrier synchronization counter and header return values. If `task_ignore_result = True` or the result backend is disabled/unreachable, header completion events are discarded, the barrier never reaches zero, and the callback deadlocks indefinitely.

> [!interview]
> **How do you handle a fan-out Chord where 9 of 10 tasks succeed and 1 fails, if you still want the callback to run and summarize the partial results?**  
> By default, any unhandled exception in a Chord header cancels the callback. To collect partial results, catch expected exceptions inside each header task and return a structured status object (e.g., `{"status": "ERROR", "reason": "..."}`) instead of raising, so the barrier completes and the callback can inspect all 10 outcomes.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Task Dependencies & Groups Quiz](/practice/quiz/backend-bg-task-dependencies-and-groups/).

<details>
<summary><strong>1. What is the key difference between a Group and a Chord?</strong></summary>

A Group fans out tasks in parallel and returns their results independently, whereas a Chord fans out a parallel Group (header) and automatically triggers a single barrier callback task once every header task completes.
</details>

<details>
<summary><strong>2. In a Celery Chain `task_a.s(10) | task_b.s(20)`, what arguments does `task_b` actually receive if `task_a` returns `99`?</strong></summary>

`task_b(99, 20)` — because `.s()` is a mutable signature, the return value of `task_a` (`99`) is prepended as the first positional argument.
</details>

<details>
<summary><strong>3. How do you prevent `task_a`'s return value from being passed into `task_b` in a Chain?</strong></summary>

Use an immutable signature: `task_a.s(10) | task_b.si(20)`.
</details>

<details>
<summary><strong>4. In BullMQ's `FlowProducer`, in what order do parent and child jobs execute?</strong></summary>

Bottom-up: the parallel child jobs execute first, and the parent job runs as the barrier callback once all children finish, reading their outputs via `job.getChildrenValues()`.
</details>

<details>
<summary><strong>5. If step 2 of a 4-step Chain raises an unhandled exception, what happens to steps 3 and 4?</strong></summary>

They are aborted immediately and never executed; if an `.on_error()` errback is attached, that error handler runs instead.
</details>

<details>
<summary><strong>6. Why does `task_ignore_result = True` break Chords?</strong></summary>

Because the Chord barrier counter and header results are persisted in the result backend; ignoring results prevents the barrier from ever detecting that all header tasks finished.
</details>

---

## Next

[02-retries-prioritization-and-rate-limiting-in-queues](../02-retries-prioritization-and-rate-limiting-in-queues/README.md)
— pipelines fail on flaky networks and downstream hiccups. Next you'll make tasks retry with backoff, design them to be idempotent so retries are safe, prioritize payment work ahead of notification emails, and rate-limit outbound calls so you don't hammer a third-party API from inside a task.
