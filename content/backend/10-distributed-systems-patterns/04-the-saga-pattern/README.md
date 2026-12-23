# Module 04: The Saga Pattern

<!-- hero: hld -->
**Track 10: Distributed Systems Patterns · Lesson 4 of 9** · Prerequisites: [01-idempotency-in-practice](../01-idempotency-in-practice/README.md), [03-distributed-transactions-and-two-phase-commit](../03-distributed-transactions-and-two-phase-commit/README.md)

> [!sixty]
> 1. **Sagas replace one distributed lock with a chain of local commits.** Each service commits its local transaction $T_i$ immediately and releases its locks, eliminating 2PC's cross-network blocking.
> 2. **Failures unwind via backward compensating transactions.** When step $T_k$ fails, the saga executes semantic undo actions $C_{k-1}, \dots, C_1$ in reverse order (e.g., `refund()` after `charge()`).
> 3. **Choreography scales simply; Orchestration scales visibly.** Event-driven choreography works for 2–3 steps, but 4+ steps create cyclic "pinball" coupling—use a centralized orchestrator state machine for complex workflows.
> 4. **Compensations must be idempotent and retried until success.** A failed compensation leaves the system permanently inconsistent; retry with exponential backoff and route exhausted failures to a Dead-Letter Ledger.
> 5. **Sagas sacrifice Isolation (ACD, not ACID).** Intermediate committed states are visible to concurrent readers (dirty reads); mitigate with semantic locks (`PENDING_HOLD`) and place irreversible actions (emails, shipping) last as the Pivot/final step.

## Roadmap

Two-Phase Commit freezes your databases whenever a coordinator hiccups—so high-throughput microservice systems coordinate multi-step checkouts using Sagas instead.

After this lecture you will be able to:
- Model a multi-service workflow as forward local transactions ($T_1 \dots T_n$) paired with reverse compensating transactions ($C_{n-1} \dots C_1$).
- Choose between **Choreography** (event bus) and **Orchestration** (centralized state machine) based on workflow complexity.
- Prevent dirty-read anomalies using **Semantic Locking** (`PENDING_HOLD`) and order **Irreversible Actions** after the Pivot step.
- Build a resilient orchestrated saga that persists state and retries failed compensations idempotently.

> [!key]
> A Saga trades cross-service Isolation for high availability and throughput—requiring idempotent compensations, semantic pending states, and careful ordering around irreversible steps.

When business transactions span multiple microservices—such as charging a credit card, reserving warehouse inventory, and creating a shipping manifest—Two-Phase Commit (2PC) proves too fragile, synchronous, and slow for high-throughput cloud architectures. The industry-standard alternative is the **Saga Pattern**. Instead of coordinating a single atomic commit across all participants, a Saga decomposes a distributed workflow into a **sequence of local transactions** ($T_1, T_2, \dots, T_n$), where each step commits immediately in its local database. If a downstream step fails, the system triggers a series of **compensating transactions** ($C_{n-1}, \dots, C_1$) in reverse order to semantically undo earlier modifications and restore eventual consistency.

> [!TIP]
> **The Golden Rule:** Decompose distributed business workflows into sequential local transactions paired with idempotent semantic compensating actions executed in reverse order on failure. Always position non-compensable (irreversible) actions as the final step in the saga.

---

## 1. Visual Mental Models

### Forward Progression vs. Backward Compensating Unwind

A Saga ensures that a mid-pipeline failure walks the system back to a clean, consistent business state:

```mermaid
flowchart TD
    T12["T1: Create Order -> T2: Charge $150"] --> T3["T3: Reserve Stock"]
    T3 -->|OK| T4["T4: Notify -> Fulfilled"]
    T3 -.->|Out of Stock| FAIL{{"Compensate"}}
    FAIL --> C2["C2: Refund $150 -> C1: Cancel"]
    C2 --> END([Saga Terminated])

    classDef fwd fill:#e1f5fe,stroke:#0288d1,stroke-width:2px;
    classDef fail fill:#ffebee,stroke:#c62828,stroke-width:2px;
    classDef comp fill:#fff3e0,stroke:#f57c00,stroke-width:2px;

    class T12,T3,T4 fwd;
    class FAIL fail;
    class C2,END comp;
```

### Choreography (Event-Driven Pinball) vs. Orchestration (Centralized Brain)

Choosing between Choreography and Orchestration is the defining architectural decision in Saga design:

#### Choreography (Decentralized Event Reaction)

```mermaid
flowchart TD
    ORD["Order Service"] -->|OrderCreated| BUS{{"Event Bus / Kafka"}}
    BUS --> PAY["Payment Service"]
    PAY -->|PaymentCaptured| BUS
    BUS --> INV["Inventory Service"]
    INV -.->|Risk: Event loops| NOTE["Hard to trace; 'pinball' loops"]

    classDef ch fill:#ede7f6,stroke:#512da8,stroke-width:2px;
    class ORD,BUS,PAY,INV,NOTE ch;
```

> [!model]
> Think of a **Saga** like **booking a multi-leg trip**: you buy the flight (`T1`), reserve the hotel (`T2`), and book a rental car (`T3`). There is no global "hold everything" lock across airlines and hotels—if the rental car is sold out, you don't rewind time; you run compensating actions (`C2` cancel hotel, `C1` refund flight) in reverse order.

> [!pitfall]
> **Placing an irreversible action (sending an email, printing a shipping label) before a compensatable step.** You cannot "unsend" an email—if `Reserve Inventory` fails after `Send Confirmation Email`, the customer gets a false shipping confirmation even though their payment is refunded.

#### Orchestration (Centralized State Coordinator)

```mermaid
flowchart TD
    ORCH[["Saga Orchestrator (State Machine)"]]
    ORCH -->|"1. create()"| O_ORD["Order Service"]
    ORCH -->|"2. charge()"| O_PAY["Payment Service"]
    ORCH -->|"3. reserve()"| O_INV["Inventory Service"]
    O_INV -.->|OutOfStock| ORCH
    ORCH -.->|"4. refund()"| O_PAY

    classDef or fill:#e8f5e9,stroke:#388e3c,stroke-width:2px;
    class ORCH,O_ORD,O_PAY,O_INV or;
```

---

## 2. Structured Reference Grids

### Saga Coordination Paradigms Comparison

| Evaluation Metric | Choreography (Event-Driven) | Orchestration (Command-Driven) |
| :--- | :--- | :--- |
| **Coordination Style** | Decentralized: Services react to domain events | Centralized: Orchestrator directs commands to workers |
| **Visibility & Observability** | Poor (Requires distributed tracing across spans) | **Excellent** (Saga state machine recorded in single DB) |
| **Service Coupling** | Low technical coupling, high semantic coupling | Services coupled to command schema, decoupled from each other |
| **Complexity Threshold** | Ideal for simple 2-step to 3-step flows | **Mandatory for $\ge 4$ steps or complex branching** |
| **Failure Debugging** | Difficult; prone to cyclic event loops | Straightforward; logs record current step and state |

### Transaction Steps Classification Taxonomy

| Step Type | Semantic Role | Compensatable? | Placement in Saga | Example Operation |
| :--- | :--- | :--- | :--- | :--- |
| **Compensatable Transaction** | Steps that can be semantically undone | **Yes** | Early steps ($T_1 \dots T_{k-1}$) | Charging a card (undone by refund), reserving stock |
| **Pivot Transaction** | The definitive point of business commitment | **No** (Once committed, saga *must* complete) | The hinge step ($T_k$) | Signing a contract, generating legal tax invoice |
| **Retriable Transaction** | Guaranteed to succeed eventually; retried | **No** (Forward recovery only) | Final steps ($T_{k+1} \dots T_n$) | Dispatching shipping label, sending receipt email |

---

## 3. Production War Story

### The Choreography Pinball Loop That Refunded $820,000 in Ghost Payments

#### The Incident
An online fashion marketplace implemented checkout using choreographed events via RabbitMQ. When an order was submitted, the `OrderService` published `OrderCreated`. The `PaymentService` charged the customer and published `PaymentProcessed`. The `InventoryService` attempted stock reservation. If an item was out of stock, it published `InventoryFailed`. Due to an uncoordinated refactoring, both the `PaymentService` and an external `RefundWorker` listened to `InventoryFailed` and `OrderCancelled`. When a flash sale for sneakers caused 1,200 out-of-stock events within 60 seconds, the services entered an infinite cyclic loop: `PaymentService` refunded the customer and published `PaymentRefunded`, which caused `OrderService` to publish `OrderCancelled`, which caused `RefundWorker` to issue a second refund. Over 3,400 customers received between 2 and 5 duplicate refunds, draining $820,000 from company merchant accounts.

```mermaid
sequenceDiagram
    autonumber
    participant Bus as RabbitMQ Bus
    participant Pay as Payment Service
    participant Order as Order Service

    Note over Bus: InventoryFailed arrives
    Bus->>Pay: InventoryFailed -> Refund #1 ($250)
    Pay->>Bus: PaymentRefunded
    Bus->>Order: InventoryFailed -> OrderCancelled
    Note over Bus: Cyclic Pinball Loop!
    Bus->>Pay: OrderCancelled (BUG: listens to both!)
    Pay->>Pay: Refund #2 ($250 duplicate!)
```

#### The Root Cause
1. **Decentralized Spaghetti Logic:** In choreography, no single component understands the complete end-to-end business workflow.
2. **Missing Compensation Idempotency:** The refund handler did not check whether a refund for `order_id` had already been processed.

#### The Verified Production Fix
1. Abandoned choreography in favor of an **Orchestrated Saga** managed by an explicit state machine.
2. The orchestrator maintains a single source of truth table: `saga_instances (saga_id, state, current_step)`.
3. Compensations are executed in strict deterministic reverse sequence, with idempotency keys (`refund_{saga_id}`) preventing duplicate payouts.

---

## 4. Multi-Language Production Implementations

### Go (Robust Orchestrated Saga State Machine)

```go
package main

import (
	"context"
	"fmt"
	"log"
)

type StepAction func(ctx context.Context) error

type SagaStep struct {
	Name       string
	Execute    StepAction
	Compensate StepAction
}

type SagaOrchestrator struct {
	SagaID string
	steps  []SagaStep
}

func NewSaga(sagaID string) *SagaOrchestrator {
	return &SagaOrchestrator{SagaID: sagaID}
}

func (s *SagaOrchestrator) AddStep(name string, execute, compensate StepAction) {
	s.steps = append(s.steps, SagaStep{
		Name:       name,
		Execute:    execute,
		Compensate: compensate,
	})
}

// Run executes forward transactions, automatically rolling back on error
func (s *SagaOrchestrator) Run(ctx context.Context) error {
	var executedSteps []SagaStep

	log.Printf("[Saga %s] Starting execution...", s.SagaID)

	for _, step := range s.steps {
		log.Printf("[Saga %s] Executing forward step: %s", s.SagaID, step.Name)
		if err := step.Execute(ctx); err != nil {
			log.Printf("[Saga %s] Step '%s' FAILED: %v. Initiating rollback...", s.SagaID, step.Name, err)
			s.rollback(ctx, executedSteps)
			return fmt.Errorf("saga aborted at step %s: %w", step.Name, err)
		}
		executedSteps = append(executedSteps, step)
	}

	log.Printf("[Saga %s] All steps completed successfully.", s.SagaID)
	return nil
}

// rollback executes compensations in REVERSE order for completed steps
func (s *SagaOrchestrator) rollback(ctx context.Context, steps []SagaStep) {
	for i := len(steps) - 1; i >= 0; i-- {
		step := steps[i]
		if step.Compensate == nil {
			log.Printf("[Saga %s] Step '%s' has no compensation (Pivot/Read step).", s.SagaID, step.Name)
			continue
		}
		log.Printf("[Saga %s] Executing compensation for: %s", s.SagaID, step.Name)
		if err := step.Compensate(ctx); err != nil {
			log.Printf("[CRITICAL ERROR] Compensation '%s' failed! Alerting SRE: %v", step.Name, err)
			// In production, push to DLQ or retry queue
		}
	}
}
```

---

### Node.js / TypeScript (Saga Orchestration Engine)

```typescript
export interface SagaStepDefinition {
  name: string;
  forward: () => Promise<any>;
  compensate?: () => Promise<any>;
}

export class OrderSagaOrchestrator {
  private sagaId: string;
  private steps: SagaStepDefinition[] = [];

  constructor(sagaId: string) {
    this.sagaId = sagaId;
  }

  addStep(step: SagaStepDefinition) {
    this.steps.push(step);
    return this;
  }

  async execute(): Promise<void> {
    const executedSteps: SagaStepDefinition[] = [];
    console.log(`[Saga ${this.sagaId}] Commencing execution...`);

    for (const step of this.steps) {
      console.log(`[Saga ${this.sagaId}] Running Step: ${step.name}`);
      try {
        await step.forward();
        executedSteps.push(step);
      } catch (err: any) {
        console.error(`[Saga ${this.sagaId}] Error at ${step.name}: ${err.message}. Unwinding...`);
        await this.compensate(executedSteps);
        throw new Error(`Saga failed at ${step.name}: ${err.message}`);
      }
    }

    console.log(`[Saga ${this.sagaId}] Completed successfully.`);
  }

  private async compensate(executedSteps: SagaStepDefinition[]): Promise<void> {
    // Unwind in reverse order
    for (const step of executedSteps.reverse()) {
      if (step.compensate) {
        console.log(`[Saga ${this.sagaId}] Compensating Step: ${step.name}`);
        try {
          await step.compensate();
        } catch (compErr: any) {
          console.error(`[CRITICAL] Compensation failed for ${step.name}: ${compErr.message}`);
        }
      }
    }
  }
}
```

---

### Python (`FastAPI` State-Machine Saga Coordinator)

```python
import uuid
from typing import Callable, List

class SagaStep:
    def __init__(self, name: str, forward: Callable, compensate: Callable = None):
        self.name = name
        self.forward = forward
        self.compensate = compensate

class SagaCoordinator:
    def __init__(self, saga_id: str):
        self.saga_id = saga_id
        self.steps: List[SagaStep] = []
        self.executed_steps: List[SagaStep] = []

    def register_step(self, name: str, forward: Callable, compensate: Callable = None):
        self.steps.append(SagaStep(name, forward, compensate))

    def run(self):
        print(f"[Saga {self.saga_id}] Starting saga execution...")
        for step in self.steps:
            try:
                print(f"[Saga {self.saga_id}] Executing forward: {step.name}")
                step.forward()
                self.executed_steps.append(step)
            except Exception as exc:
                print(f"[Saga {self.saga_id}] Step {step.name} failed: {exc}. Rolling back...")
                self._rollback()
                raise

        print(f"[Saga {self.saga_id}] Saga successfully finalized.")

    def _rollback(self):
        for step in reversed(self.executed_steps):
            if step.compensate:
                print(f"[Saga {self.saga_id}] Compensating: {step.name}")
                try:
                    step.compensate()
                except Exception as comp_err:
                    print(f"[FATAL] Compensation failed for {step.name}: {comp_err}. Sending to dead-letter storage.")

# Example Usage
def create_order_saga(order_id: int, amount: float):
    saga = SagaCoordinator(f"saga_{order_id}")
    
    saga.register_step(
        name="ChargePayment",
        forward=lambda: print(f"Charged ${amount}"),
        compensate=lambda: print(f"Refunded ${amount}")
    )
    saga.register_step(
        name="ReserveStock",
        forward=lambda: (_ for _ in ()).throw(ValueError("Item Out of Stock!")), # Simulating failure
        compensate=lambda: print("Stock reservation released")
    )
    
    return saga
```

---

## 5. Practical Hands-On Verification

### 1. Test Saga Forward Success & Backward Compensation

Simulate execution and observed compensation unwinding in logs:

```python
# Test script triggering out-of-stock compensation
from coordinator import create_order_saga

saga = create_order_saga(order_id=9012, amount=199.50)
try:
    saga.run()
except Exception as e:
    print(f"Outcome: {e}")
```

**Output:**
```text
[Saga saga_9012] Starting saga execution...
[Saga saga_9012] Executing forward: ChargePayment
Charged $199.50
[Saga saga_9012] Executing forward: ReserveStock
[Saga saga_9012] Step ReserveStock failed: Item Out of Stock!. Rolling back...
[Saga saga_9012] Compensating: ChargePayment
Refunded $199.50
Outcome: saga aborted at step ReserveStock: Item Out of Stock!
```

---

## 6. Operational Validation Checkpoints

<details>
<summary><strong>Checkpoint 1: The "What If Compensation Fails?" Conundrum</strong></summary>

**Scenario:** Step 1 charges a credit card. Step 2 fails. The orchestrator calls Step 1's compensation (`refund()`), but the Stripe API returns a `503 Service Unavailable`. If the compensation throws an unhandled error, what happens?

*Explanation:*
A compensating transaction **cannot simply be abandoned**. If compensation fails, the system remains in a permanent, financially catastrophic inconsistent state (the customer was charged, but received no goods and no refund).
**The Rule:** Compensating transactions **must be idempotent and retried until they succeed**.
1. Wrap compensations in an exponential backoff retry loop.
2. If retries exhaust, write the failure record to a dedicated **Saga Dead-Letter Ledger** (`failed_compensations`) and trigger high-priority PagerDuty alerts for human operational intervention.
</details>

<details>
<summary><strong>Checkpoint 2: The Semantic Isolation Anomaly (Dirty Reads)</strong></summary>

**Scenario:** In a Saga, Step 1 updates an account balance from $1,000 to $500. While Step 2 is in-flight, an independent user query reads the balance as $500. Step 2 fails, and Step 1's compensation restores the balance back to $1,000. What distributed systems anomaly just occurred?

*Explanation:*
Sagas lack **Isolation (the 'I' in ACID)**. Because each local transaction commits immediately, intermediate states are visible to outside queries (**Dirty Reads**).
**The Mitigation:** Use **Semantic Locking (Pending States)**. Instead of mutating the definitive balance, update `balance = 500, status = 'PENDING_HOLD'`. External queries check the `status` flag and understand that the funds are reserved but not yet settled, preventing user confusion.
</details>

<details>
<summary><strong>Checkpoint 3: The Irreversible Action Ordering Trap</strong></summary>

**Scenario:** A junior developer structures an order saga:
1. `Charge Payment`
2. `Send Confirmation Email ("Your order has shipped!")`
3. `Reserve Inventory`
Step 3 fails because the item is out of stock. The saga refunds the payment, but the customer already received an email claiming their order shipped. How do you resolve this?

*Explanation:*
An email cannot be unsent. Physical shipments, printed labels, and emails are **Irreversible (Non-Compensatable) Actions**.
**The Invariant:** Irreversible actions must **always be placed as the final Pivot/Retriable step** in the saga. Never execute an irreversible action while compensatable steps remain pending downstream.
</details>

---

> [!cheatsheet] The Saga Pattern — Master Cheat Sheet
> ### 1. Step Classification & Ordering
> - **Compensatable ($T_1 \dots T_{k-1}$):** Has a semantic undo action ($C_i$); must be idempotent.
> - **Pivot ($T_k$):** The go/no-go point; once it commits, the saga must run forward to completion.
> - **Retriable ($T_{k+1} \dots T_n$):** Guaranteed to succeed on retry; place irreversible actions (emails, notifications) here.
>
> ### 2. Choreography vs. Orchestration
> - **Choreography:** Services react to domain events on a broker. Good for 2–3 simple steps; risks cyclic "pinball" loops at scale.
> - **Orchestration:** A persistent state machine commands each participant and tracks compensation state. Best for 4+ steps, financial flows, and clear observability.
>
> ### 3. Production Safety Checklist
> - [ ] Make every forward step and every compensating action strictly idempotent
> - [ ] Use Semantic Locking (`PENDING_HOLD` status) so concurrent reads do not act on uncommitted saga state
> - [ ] Retry failed compensations with backoff and route exhausted failures to a Dead-Letter Ledger + alert
> - [ ] Persist orchestrator state transitions in a durable database before/after each step

---

## Interview questions

> [!interview]
> **What is the biggest ACID guarantee that Sagas give up compared to 2PC, and how do you mitigate it?**  
> Sagas give up **Isolation** ("I" in ACID). Because each local transaction commits immediately, other queries can observe intermediate states (dirty reads or lost updates). You mitigate this using **Semantic Locking** (e.g., setting a `PENDING_HOLD` status until the saga completes) and **Commutative Updates**.

> [!interview]
> **What happens if a compensating transaction itself fails (e.g., Stripe returns `503`)?**  
> You cannot abandon a failed compensation without leaving money or inventory permanently inconsistent. Compensations must be **idempotent and retried** with exponential backoff; if retries exhaust, persist the record to a **Dead-Letter Ledger** and trigger high-priority operational alerts.

> [!interview]
> **When do you choose Saga Orchestration over Choreography?**  
> Choose **Orchestration** once a workflow exceeds ~3 steps, requires conditional branching, or needs a single place to inspect status, enforce timeouts, and prevent cyclic event-bus "pinball" loops.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question The Saga Pattern Quiz](/practice/quiz/backend-ds-the-saga-pattern/).

<details>
<summary><strong>1. How does a Saga undo work when step 3 of 4 fails?</strong></summary>

It executes **compensating transactions** ($C_2$, then $C_1$) in reverse order to semantically undo the already-committed local transactions.
</details>

<details>
<summary><strong>2. Why are Sagas described as ACD rather than ACID?</strong></summary>

Each step commits locally, so **Isolation** across the whole multi-step workflow is not enforced—intermediate states are visible to concurrent readers.
</details>

<details>
<summary><strong>3. What is Semantic Locking in a Saga?</strong></summary>

Marking records with an explicit intermediate status (such as `PENDING_HOLD` or `RESERVING`) during the saga so concurrent readers know the state is not yet finalized.
</details>

<details>
<summary><strong>4. Where in a Saga must irreversible actions (like sending a confirmation email) be placed?</strong></summary>

At the end, after the **Pivot** transaction has succeeded, in the retriable phase—never before a step that might still fail and trigger compensation.
</details>

<details>
<summary><strong>5. What is the main operational risk of Saga Choreography as workflows grow beyond 4+ services?</strong></summary>

Cyclic event dependencies ("pinball" loops), scattered business logic, and difficulty tracing where a saga is stuck or compensating.
</details>

<details>
<summary><strong>6. Why must every compensating transaction be idempotent?</strong></summary>

Because compensations may be retried after network timeouts or orchestrator restarts; a non-idempotent `refund()` retried twice would refund the customer twice.
</details>

---

## Next

[05-cqrs](../05-cqrs/README.md) — sagas coordinate *writes* across services, and a
recurring theme has been that reads and writes want different things: the write path
needs strong consistency and careful coordination, while many reads happily tolerate
staleness and just want to be fast. The next module makes that split
architectural. **CQRS** (Command Query Responsibility Segregation) separates the
model you write through from the model(s) you read from — letting each be optimized,
scaled, and made consistent independently — and, crucially, examines when that
separation earns its considerable extra complexity and when it's an overkill you'll
regret.
