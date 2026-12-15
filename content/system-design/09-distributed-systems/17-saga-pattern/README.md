# Saga Pattern: Choreography vs Orchestration & Compensations

<!-- hero: hld -->
**Track 09: Distributed Systems · Lesson 17 of 22** · Prerequisites: [Lesson 15: Distributed Transactions in Microservices](../15-distributed-transactions-in-microservices/README.md) · [Lesson 16: Two-Phase Commit](../16-two-phase-commit-explained-and-why-it-blocks/README.md)

> [!sixty]
> 1. **Order steps by reversibility.** Put cheap-to-undo **compensatable** steps first, the **pivot** (point of no return) in the middle, and **retriable** steps after it—reserving stock before charging a card eliminates thousands of costly refunds.
> 2. **Compensations are new transactions, not DB rollbacks.** Refunds and stock releases are visible to users and carry real fees; every step and compensation must be idempotent and retried until it succeeds.
> 3. **Persist the saga log.** An in-memory orchestrator that crashes mid-flight leaves sagas abandoned half-done (~3.6% in simulation); a durable saga log lets it resume cleanly.
> 4. **Choreography vs. orchestration.** Choreography (event reaction) suits 2–3 step flows; orchestration (central state machine) makes complex branching, timeouts, and observability manageable.
> 5. **Guard against missing isolation.** Sagas expose intermediate states, so use semantic locks (`PENDING`, `RESERVED`), commutative updates, and deadlines with stuck-saga alerts.

> [!TIP]
> **Free PDF Notes:** [Download SD-H-017.pdf](/notes/system-design/SD-H-017.pdf)

## Roadmap

Lesson 15 introduced sagas as the alternative to 2PC; this lesson covers the engineering mechanics that keep a production saga from leaking money—step ordering, pivot transactions, durable state, and choreography vs. orchestration.

After this lecture you will be able to:
- Classify saga steps into **compensatable**, **pivot**, and **retriable** transactions and order them to minimize undo cost.
- Prove mathematically why putting cheap-to-undo steps (stock reservation) before costly ones (card charge) eliminates unnecessary refunds.
- Build a crash-resumable **orchestrator** backed by a durable saga log and idempotent steps/compensations.
- Choose between **choreography** and **orchestration** based on flow complexity, cyclic dependency risk, and timeout needs.
- Apply isolation countermeasures (`PENDING` semantic locks, commutative updates, re-reads) to handle concurrent sagas.

> [!key]
> A saga coordinates local ACID transactions with business-level **compensations**—ordering **compensatable** steps before the **pivot** and **retriable** steps after it, backed by a durable saga log and idempotent retries.

---

## 1. What a Saga Is, and What It Isn't

Lesson 15 explained *why* sagas exist: no transaction spans several databases. This lesson is how to build one well.

| Term | Precise Meaning | Example |
| :--- | :--- | :--- |
| **Saga** | A reliably coordinated sequence of local transactions | Order → stock → payment → confirm |
| **Local transaction** | An ordinary ACID transaction inside one service | `INSERT INTO reservations` |
| **Compensation** | A business-level undo of a completed step | Release stock, refund |
| **Compensatable step** | Can be undone | Reserve stock |
| **Pivot transaction** | The go/no-go step: after it succeeds the saga will complete | Charge the card |
| **Retriable step** | After the pivot; cannot fail permanently, retried until done | Confirm order, send email |
| **Choreography** | No central coordinator; services publish and react to events | Order service emits `OrderCreated` |
| **Orchestration** | A coordinator (orchestrator) tells participants what to do and tracks state | "Order saga" state machine |
| **Not** | An ACID transaction: intermediate states are visible | `PENDING` orders exist |

### Why It Matters
1. It is the default answer to every cross-service workflow in interviews and in practice.
2. The difference between a saga that works and one that leaks money is in the *details*: step order, idempotent compensations, durable state.
3. Choreography vs orchestration is a standard trade-off question.

---

## 2. Anatomy: Step Types and Step Order

Sagas work best when steps are ordered by how reversible they are:

```mermaid
flowchart TD
    A["1. create order PENDING (comp.)"] --> B["2. reserve stock (comp.)"]
    B --> C["3. charge card (PIVOT)"]
    C --> D["4. confirm order (retriable)"]
    D --> E["5. send email (retriable)"]
    C -. fails .-> B2["release stock"] --> A2["cancel order"]
```

| Phase | Steps | If a step fails |
| :--- | :--- | :--- |
| **Compensatable** (before the pivot) | Create order, reserve stock | Run compensations of earlier steps in reverse |
| **Pivot** | Charge the card | It decides: success means the saga will finish; failure means compensate |
| **Retriable** (after the pivot) | Confirm order, send email | Retry until success; never roll back |

**Compensations are not rollbacks.** A refund is a *new* transaction, visible to the customer and carrying fees. Put the step most likely to fail, and costliest to undo, as late as possible before the pivot.

> [!model]
> Think of the **pivot transaction** as a plane's takeoff decision speed ($V_1$): before $V_1$ (compensatable steps), you can abort and taxi back to the gate; once you pass $V_1$ (the pivot), you are committed to flying and must complete the remaining steps (retriable) to land safely.

> [!pitfall]
> **Putting the card charge before stock reservation.** Both orders have the exact same completion rate, but charging first and then discovering an 8% out-of-stock rate triggers ~7,800 paid-and-refunded orders per 100,000 checkouts—burning payment fees and customer trust for nothing.

---

## 3. Mathematical Model: Step Order and Expected Cost

Let steps 1…k have failure probabilities $f_i$ and *undo costs* $u_i$. If steps run in order and step $j$ fails, the compensations of steps $1\ldots j-1$ run. The expected compensation cost is

$$E[\text{cost}] = \sum_{j} \Big(\prod_{i<j}(1-f_i)\Big) f_j \sum_{i<j} u_i$$

For two steps A then B, $E = (1-f_A) f_B\, u_A$ (only A needs undoing if B fails), plus nothing when A fails first. So the **order matters**: put the step with the larger $u_A f_B$ product *second*.

Example: stock reservation fails 8% of the time and is free to undo (release); card charge fails 3% and undoing it costs a refund. Stock first then card: refunds are never needed (a card failure only releases stock). Card first then stock: $0.97 \times 0.08 \approx 7.8\%$ of sagas need a refund.

**Durability.** If the orchestrator crashes after step $j$ with probability $c$ per step and keeps no persistent state, a saga is abandoned half done with probability about $1-(1-c)^{k}$. With a persisted saga log it resumes instead.

---

## 4. Metrics & Percentiles

| Metric | Meaning | Alert when |
| :--- | :--- | :--- |
| **Sagas by state** | Running / completed / compensating / compensated / failed | "Failed" (compensation stuck) above 0 |
| **Saga age $p_{99}$** | Start to terminal | Exceeds the saga deadline |
| **Compensation rate** | Business rollbacks | Sudden change (a dependency is unhealthy) |
| **Refund rate** | Compensations that cost money | Rising: reorder steps or fix the cause |
| **Retries per step** | Redeliveries | Persistent retries: a bad dependency |
| **Orphaned `PENDING` entities** | Orders older than the deadline | Any |

### Worked Example (orchestrated order saga)
The order orchestrator stores `saga_id`, current step and a step log. It sends `ReserveStock` to inventory and waits for the reply event. On success it sends `ChargeCard` to payment (with an idempotency key); on `PaymentDeclined` it sends `ReleaseStock` and then `CancelOrder`. After the card succeeds it sends `ConfirmOrder` and `SendEmail`, retrying each until acknowledged. If the orchestrator restarts, it reads the log and continues from the last recorded step.

---

## 5. Compounding: Step Order and Durable State, Measured

A simulation of 100,000 sagas (Python 3.13): flow = reserve stock (8% fail), charge card (3% fail), then retriable steps; the orchestrator may crash after any step with probability 2%.

| Order of steps | Persisted saga log | Completed | Compensated | Refunds issued | Sagas **abandoned** half done |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Reserve stock, then charge | yes | 89,212 | 10,788 | **0** | 0 |
| Reserve stock, then charge | **no** | 85,586 | 10,779 | 0 | **3,635** |
| Charge, then reserve stock | yes | 89,212 | 10,788 | **7,793** | 0 |
| Charge, then reserve stock | **no** | 85,640 | 10,612 | 7,638 | **3,748** (all holding a charge) |

Two independent lessons:
- **Step order:** with the same outcomes, charging first created **7,793 refunds** per 100,000 orders (fees, support tickets); reserving first created none.
- **Durability:** without a persisted log, 3.6 to 3.7% of sagas ended abandoned, and in the charge-first design *every one of them* had taken a customer's money.

---

## 6. Numbers Every Engineer Must Know

| Item | Typical | Implication |
| :--- | :---: | :--- |
| Steps per saga | 3 to 7 | Complexity grows quickly with steps |
| Retries for retriable steps | Until success, with backoff | They may not fail permanently |
| Saga deadline | Minutes to hours | Then escalate |
| Compensation | Idempotent, retried | Keyed by the original transaction ID |
| Orchestrator state | One row or event stream per saga | Must be durable |
| Isolation | None | Use `PENDING` states and semantic locks |

---

## 7. Protocol Deep Dive: Choreography vs Orchestration

### Choreography: services react to events

```mermaid
sequenceDiagram
    participant O as Order
    participant I as Inventory
    participant P as Payment
    O->>I: OrderCreated
    I->>P: StockReserved
    P->>O: PaymentCompleted
    Note over P: if declined
    P->>I: PaymentFailed
    I->>O: StockReleased
    O->>O: order CANCELLED
```

### Orchestration: a coordinator drives the saga

```mermaid
sequenceDiagram
    participant S as Order saga (orchestrator)
    participant I as Inventory
    participant P as Payment
    S->>I: ReserveStock
    I-->>S: StockReserved
    S->>P: ChargeCard
    P-->>S: PaymentDeclined
    S->>I: ReleaseStock (compensation)
    I-->>S: StockReleased
    S->>S: state = COMPENSATED
```

| | Choreography | Orchestration |
| :--- | :--- | :--- |
| **Coordination** | Events between services | A central orchestrator |
| **Pros** | No single coordinator, loose coupling, simple for 2 or 3 steps | The whole flow is visible, easier to test and to add timeouts and retries |
| **Cons** | Hard to follow, cyclic dependencies, no single place for state | The orchestrator is another component (must be durable and replicated) |
| **Best for** | Short, stable flows | Longer or evolving flows with many branches |

**Isolation countermeasures** (sagas lack the "I" in ACID): mark records `PENDING` so other flows see them as in progress (a *semantic lock*), prefer commutative updates, re-read a value before acting on it, and order steps so that early steps are the reversible ones.

---

## 8. Hierarchical Budgets & Design Rules

| Slice | Rule | Control |
| :--- | :--- | :--- |
| Step order | Compensatable first, pivot, then retriable | Design review per saga |
| State | Durable saga log, one per saga | Database table or workflow engine |
| Steps | Each is idempotent (idempotency key) | Dedup at the participant |
| Compensations | Idempotent, retried, alert if stuck | Keyed by original transaction ID |
| Timeouts | Per step and per saga | Deadline then compensate or escalate |
| Visibility | Intermediate states are explicit | `PENDING`, `RESERVED` |
| Choice | Orchestrate anything beyond 3 or 4 steps | Choreography for simple flows |

---

## 9. Top Mitigations

1. **Order steps by reversibility**, with the pivot after the compensatable steps.
2. **Persist the saga state** and resume from it after crashes.
3. **Make every step and every compensation idempotent.**
4. **Retry compensations and retriable steps** with backoff; alert when stuck.
5. **Use explicit intermediate states** instead of hoping nobody reads half-done data.
6. **Set a deadline** per saga and alert on sagas older than it.
7. **Prefer orchestration** (or a workflow engine) as flows grow, with clear observability.

---

## 10. Reference Case: Step Functions and the Official Warnings

AWS's Prescriptive Guidance describes the saga pattern as "a failure management pattern that helps establish consistency in distributed applications, and coordinates transactions between multiple microservices". Its worked illustration is an order-processing flow built with **AWS Step Functions** (an orchestrator): each step, such as `ProcessPayment`, has separate paths for success (`UpdateCustomerAccount`) and failure (`Cancel Order`).

It lists when to use the pattern:
- the application needs data consistency across several microservices without tight coupling;
- there are long-lived transactions and you do not want other microservices blocked if one runs long;
- you need to be able to roll back if an operation fails in the sequence.

And it adds a caution worth repeating in an interview: "The saga pattern is difficult to debug and its complexity increases with the number of microservices. The pattern requires a complex programming model that develops and designs compensating transactions for rolling back and undoing changes."

```mermaid
flowchart TD
    S[Step Functions state machine] --> P[ProcessPayment]
    P -->|success| U[UpdateCustomerAccount]
    P -->|failure| C[Cancel Order]
```

Chris Richardson's pattern page (microservices.io) lists the same trade-off from the other side: the saga gives "a reliably coordinated sequence of local transactions", but "the lack of isolation means that there's risk that the concurrent execution of multiple sagas" interferes, so teams must add countermeasures.

**Lesson:** an orchestrated saga on a workflow engine gives you the durable state and retries for free, but not the compensation logic, the idempotency or the isolation: those remain your design work.

---

## 11. Multi-Language Production Code Tabs

A resumable orchestrator: each step and compensation is recorded in a log, so a restart continues where it stopped.

````carousel
```go
// Go: resumable saga orchestrator (in-memory log stands in for a durable table).
package main

type Step struct {
	Name       string
	Do         func() error
	Compensate func() error // idempotent
}

type Orchestrator struct {
	Steps []Step
	Log   map[string]bool // "do:<name>" / "undo:<name>" -> done
}

// Run resumes from the log: steps already done are skipped.
func (o *Orchestrator) Run() error {
	for i, s := range o.Steps {
		if o.Log["do:"+s.Name] {
			continue
		}
		if err := s.Do(); err != nil {
			o.compensate(i) // undo completed steps in reverse
			return err
		}
		o.Log["do:"+s.Name] = true // persist after each step
	}
	return nil
}

func (o *Orchestrator) compensate(failedAt int) {
	for i := failedAt - 1; i >= 0; i-- {
		s := o.Steps[i]
		if o.Log["undo:"+s.Name] || !o.Log["do:"+s.Name] {
			continue
		}
		for s.Compensate() != nil { // retried until it works (add backoff and a limit in production)
		}
		o.Log["undo:"+s.Name] = true
	}
}
```
<!-- slide -->
```typescript
// TypeScript: resumable saga orchestrator (the Map stands in for a durable table).
interface Step {
  name: string;
  run: () => Promise<void>;
  compensate: () => Promise<void>; // idempotent
}

export class Orchestrator {
  log = new Map<string, boolean>();
  private steps: Step[];

  constructor(steps: Step[]) {
    this.steps = steps;
  }

  async runSaga(): Promise<void> {
    for (let i = 0; i < this.steps.length; i++) {
      const s = this.steps[i];
      if (this.log.get(`do:${s.name}`)) continue; // resume: already done
      try {
        await s.run();
        this.log.set(`do:${s.name}`, true); // persist after each step
      } catch (err) {
        await this.compensate(i);
        throw err;
      }
    }
  }

  private async compensate(failedAt: number): Promise<void> {
    for (let i = failedAt - 1; i >= 0; i--) {
      const s = this.steps[i];
      if (!this.log.get(`do:${s.name}`) || this.log.get(`undo:${s.name}`)) continue;
      for (;;) {
        try {
          await s.compensate();
          break;
        } catch {
          /* retry with backoff in production */
        }
      }
      this.log.set(`undo:${s.name}`, true);
    }
  }
}
```
<!-- slide -->
```python
# Python: the step-order and durability experiment, and a resumable orchestrator (stdlib only).
import random


def run_sagas(order, n=100_000, seed=17, p_stock=0.08, p_card=0.03, p_crash=0.02, persisted=True):
    """order = 'reserve_first' or 'charge_first'. The orchestrator may crash after any step.
    persisted=True: it resumes from its saga log. persisted=False: the saga is abandoned where it stood."""
    rng = random.Random(seed)
    first, second = ("stock", "card") if order == "reserve_first" else ("card", "stock")
    p_fail = {"stock": p_stock, "card": p_card}
    out = dict(completed=0, compensated=0, refunds=0, abandoned=0, abandoned_charged=0)
    for _ in range(n):
        held = {"stock": False, "card": False}
        crashed = False
        for name in (first, second):
            if rng.random() < p_fail[name]:                         # this step fails: run compensations
                if held[first]:
                    if first == "card":
                        out["refunds"] += 1                          # a refund costs fees and a support ticket
                    held[first] = False
                out["compensated"] += 1
                break
            held[name] = True
            if rng.random() < p_crash:                               # orchestrator crashes after this step
                if persisted:
                    continue                                         # resumes from the log: nothing is lost
                crashed = True
                break
        else:
            out["completed"] += 1
        if crashed:
            out["abandoned"] += 1
            out["abandoned_charged"] += held["card"]
    return out


class Orchestrator:
    """Steps are (name, do, undo). The log makes it resumable after a crash."""

    def __init__(self, steps, log=None):
        self.steps, self.log = steps, log if log is not None else {}

    def run(self):
        for i, (name, do, _) in enumerate(self.steps):
            if self.log.get(("do", name)):
                continue                                            # resume: already done
            try:
                do()
            except Exception:
                self.compensate(i)
                return "COMPENSATED"
            self.log[("do", name)] = True                           # persist after each step
        return "COMPLETED"

    def compensate(self, failed_at):
        for name, _, undo in reversed(self.steps[:failed_at]):
            if self.log.get(("do", name)) and not self.log.get(("undo", name)):
                undo()                                              # idempotent; retried in production
                self.log[("undo", name)] = True
```
<!-- slide -->
```csharp
// C#: resumable saga orchestrator (the dictionary stands in for a durable table).
public sealed record SagaStep(string Name, Func<Task> Run, Func<Task> Compensate);

public sealed class Orchestrator
{
    private readonly IReadOnlyList<SagaStep> _steps;
    public Dictionary<string, bool> Log { get; } = new();

    public Orchestrator(IReadOnlyList<SagaStep> steps) => _steps = steps;

    public async Task RunAsync()
    {
        for (var i = 0; i < _steps.Count; i++)
        {
            var s = _steps[i];
            if (Log.GetValueOrDefault($"do:{s.Name}")) continue; // resume: already done
            try
            {
                await s.Run();
                Log[$"do:{s.Name}"] = true; // persist after each step
            }
            catch
            {
                await CompensateAsync(i);
                throw;
            }
        }
    }

    private async Task CompensateAsync(int failedAt)
    {
        for (var i = failedAt - 1; i >= 0; i--)
        {
            var s = _steps[i];
            if (!Log.GetValueOrDefault($"do:{s.Name}") || Log.GetValueOrDefault($"undo:{s.Name}")) continue;
            while (true)
            {
                try { await s.Compensate(); break; } catch { /* backoff and a limit in production */ }
            }
            Log[$"undo:{s.Name}"] = true;
        }
    }
}
```
````

---

## 12. Hands-On CLI Verification Workflows

Section 5 comes from the Python tab's `run_sagas` (Python 3.13, seed 17):

```python
for order in ("reserve_first", "charge_first"):
    for persisted in (True, False):
        print(order, persisted, run_sagas(order, persisted=persisted))
```

```text
reserve_first True   completed 89212  compensated 10788  refunds    0  abandoned    0
reserve_first False  completed 85586  compensated 10779  refunds    0  abandoned 3635
charge_first  True   completed 89212  compensated 10788  refunds 7793  abandoned    0
charge_first  False  completed 85640  compensated 10612  refunds 7638  abandoned 3748
```

The orchestrator in the same tab, with a failing third step and a restart:

```python
done = []
steps = [("order", lambda: done.append("order"), lambda: done.remove("order")),
         ("stock", lambda: done.append("stock"), lambda: done.remove("stock")),
         ("card",  lambda: (_ for _ in ()).throw(RuntimeError("declined")), lambda: None)]
o = Orchestrator(steps)
print(o.run(), done, sorted(k for k, v in o.log.items() if v))
# COMPENSATED [] [('do', 'order'), ('do', 'stock'), ('undo', 'order'), ('undo', 'stock')]
```

In a real system, query the saga table by state and age (for example `SELECT state, count(*), min(started_at) FROM sagas GROUP BY state`) and alert on anything non-terminal past its deadline.

---

## 13. Common Mistakes to Avoid

1. **No durable saga state**: a crash abandons the saga half done.
2. **Compensations that are not idempotent**, or that are tried once.
3. **Wrong step order**: expensive, failure-prone steps first, causing needless refunds.
4. **Treating a compensation as a rollback**: it is a new, visible transaction.
5. **No timeouts or deadlines.**
6. **Cyclic event chains** in choreography that nobody can trace.
7. **Hiding intermediate state**, so other flows read `PENDING` data as final.
8. **Reaching for sagas where one service and one transaction would do.**

---

## 14. Key Terms Glossary

| Key Term | Definition |
| :--- | :--- |
| **Saga** | Reliable sequence of local transactions with compensations. |
| **Compensating transaction** | A business-level undo of a completed step. |
| **Pivot transaction** | The step after which the saga is committed to finish. |
| **Retriable transaction** | A step after the pivot, retried until it succeeds. |
| **Choreography** | Event-driven coordination with no central controller. |
| **Orchestration** | A central coordinator directs the participants. |
| **Orchestrator** | The component (or workflow engine) that stores and advances saga state. |
| **Semantic lock** | A state flag such as `PENDING` marking a record as mid-saga. |
| **Idempotency key** | A unique key that makes repeating a step harmless. |
| **Saga log** | The durable record of completed steps and compensations. |

---

## 15. System Design Interview Questions & Answers

### Basic Conceptual Questions

<details>
<summary><strong>Q1: What is a saga? [BASIC]</strong></summary>

**Answer:**
A sequence of local transactions, one per service, each with a compensation. If a step fails, the compensations of the completed steps run in reverse, so the business operation ends fully done or fully undone.
</details>

<details>
<summary><strong>Q2: Choreography vs orchestration? [BASIC]</strong></summary>

**Answer:**
In choreography each service publishes events and reacts to others' events; no coordinator. In orchestration a central orchestrator sends commands and tracks state. Choreography suits short flows; orchestration makes longer flows visible, testable and easier to add timeouts to.
</details>

<details>
<summary><strong>Q3: What is a compensating transaction? [BASIC]</strong></summary>

**Answer:**
A new transaction that semantically undoes a completed one: refund a charge, release reserved stock, cancel an order. It is not a database rollback; it is visible and may have side effects such as fees.
</details>

<details>
<summary><strong>Q4: What is a pivot transaction? [BASIC]</strong></summary>

**Answer:**
The step that decides whether the saga will complete. Steps before it are compensatable; steps after it are retriable and must not fail permanently. Charging the card is a typical pivot.
</details>

### Scenario-Based Architecture Questions

<details>
<summary><strong>Q5: Design the order flow with payment and inventory. [SCENARIO]</strong></summary>

**Answer:**
Orchestrated saga: create order `PENDING`; reserve stock (compensation: release); charge the card (pivot, with an idempotency key); then confirm the order and send the email as retriable steps. Persist saga state, make every step and compensation idempotent, set a deadline, and alert on stuck sagas.
</details>

<details>
<summary><strong>Q6: Should you reserve stock before or after charging? [SCENARIO]</strong></summary>

**Answer:**
Reserve first: releasing stock is cheap and free, while refunding a charge costs fees and a support ticket. In the simulation, reserve-first needed 0 refunds per 100,000 sagas and charge-first needed 7,793, with identical outcomes otherwise.
</details>

<details>
<summary><strong>Q7: The orchestrator crashes mid-saga. What happens? [SCENARIO]</strong></summary>

**Answer:**
If saga state is durable, a restarted orchestrator reads the log and continues (steps are idempotent, so re-sending the in-flight step is safe). If state is only in memory the saga is abandoned: in the simulation 3.6% of sagas were left half done, and in the charge-first design every one had taken the customer's money.
</details>

<details>
<summary><strong>Q8: A compensation keeps failing. What now? [SCENARIO]</strong></summary>

**Answer:**
Retry with backoff (the compensation is idempotent), cap the attempts, and escalate to an alert and a manual task with the saga's state, so a human can finish it. Never drop it silently.
</details>

### Advanced & Tricky Interview Questions

<details>
<summary><strong>Q9: How do you handle the lack of isolation? [TRICKY]</strong></summary>

**Answer:**
Make intermediate state explicit (`PENDING`, `RESERVED`) as a semantic lock, prefer commutative updates, re-read before acting, and order steps so early ones are reversible. Accept that other flows may see in-progress data and design them to tolerate it.
</details>

<details>
<summary><strong>Q10: Why is choreography hard at scale? [TRICKY]</strong></summary>

**Answer:**
The flow lives implicitly in many services' event handlers: nobody can see the whole saga, cyclic dependencies appear, and there is no single place for state, timeouts or compensation tracking. Orchestration or a workflow engine centralises that.
</details>

<details>
<summary><strong>Q11: Saga vs 2PC in one sentence each? [TRICKY]</strong></summary>

**Answer:**
2PC gives atomicity and isolation by holding locks across participants and blocking if the coordinator fails; a saga gives eventual atomicity with no cross-service locks, at the cost of visible intermediate states and compensation logic.
</details>

<details>
<summary><strong>Q12: What are the main risks the AWS guidance calls out? [TRICKY]</strong></summary>

**Answer:**
It is difficult to debug and its complexity grows with the number of services, and it needs a complex programming model for designing the compensating transactions. Use it when you need consistency across services without tight coupling and the ability to roll back, not by default.
</details>

---

## Interview questions

> [!interview]
> **How should you order the steps of an e-commerce order saga (order, stock, payment, email), and why?**  
> Order by reversibility: (1) create order `PENDING` (compensatable), (2) reserve stock (compensatable, free to release), (3) charge the card (the **pivot** transaction, costly to refund), (4) confirm order and send email (**retriable** steps, retried until they succeed). Reserving stock before charging prevents unnecessary refunds when items are out of stock.

> [!interview]
> **When should you choose choreography vs. orchestration for a saga?**  
> Choose **choreography** for short, linear 2–3 step flows where loose coupling matters and no central state is needed. Choose **orchestration** (or a workflow engine like Temporal, Camunda, or AWS Step Functions) for 4+ steps, branching compensations, per-step timeouts, and central visibility—remembering that the orchestrator itself must persist durable state.

> [!interview]
> **How do you prevent an orchestrator crash from leaving a saga half-finished?**  
> Persist every step completion (`do:<step>`) and compensation (`undo:<step>`) in a durable saga log before advancing, and make every step and compensation idempotent. On restart, the orchestrator reads the log, skips completed steps, and resumes from the last unrecorded step.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Saga Pattern Quiz](/practice/quizzes/ds-saga-pattern/).

<details>
<summary><strong>1. What are the three types of transactions in a saga?</strong></summary>

**Compensatable** (before the pivot, can be undone), **pivot** (the go/no-go step), and **retriable** (after the pivot, guaranteed to eventually succeed via retries).
</details>

<details>
<summary><strong>2. Why is a compensating transaction not equivalent to a database `ROLLBACK`?</strong></summary>

Earlier local transactions have already committed and are visible to other services and customers. A compensation is a brand-new forward transaction (like issuing a refund) that semantically undoes the effect and may incur fees.
</details>

<details>
<summary><strong>3. In the 100,000-saga simulation, why did `reserve_first` issue 0 refunds while `charge_first` issued 7,793?</strong></summary>

When stock fails (8%) after a card charge, a refund is required; when stock is reserved first and fails, nothing was charged yet, and if the card later declines (3%), releasing stock is free.
</details>

<details>
<summary><strong>4. What happens when an orchestrator keeps saga state only in memory and crashes?</strong></summary>

In-flight sagas are abandoned half-done (~3.6% in the simulation), potentially leaving customers charged with no order or reserved inventory leaked forever.
</details>

<details>
<summary><strong>5. How do you mitigate the lack of ACID isolation between concurrent sagas?</strong></summary>

Use explicit semantic-lock states (`PENDING`, `RESERVED`), prefer commutative updates (like `+delta`/`-delta` adjustments), and re-read records before acting on them.
</details>

<details>
<summary><strong>6. What should happen if a retried compensation still fails after max attempts?</strong></summary>

Never drop it silently—escalate immediately to a high-priority alert and a dead-letter / manual-intervention queue with the full saga log so an operator can resolve it.
</details>

---

## 16. One-Page Master Cheat Sheet

> [!cheatsheet] Saga Pattern — Master Cheat Sheet
> ### 1. Step Anatomy & Ordering
> - **Compensatable $\rightarrow$ Pivot $\rightarrow$ Retriable:** Put cheap-to-undo steps first, the point of no return in the middle, and guaranteed-to-retry steps last.
> - **Expected Undo Cost:** Order steps to minimize $(1 - f_A) f_B u_A$ (e.g., reserve stock before charging card).
>
> ### 2. Coordination & Durability
> - **Choreography:** Event-driven, no coordinator; best for 2–3 simple steps.
> - **Orchestration:** Central state machine (Temporal, Step Functions, DB table); best for 4+ steps, timeouts, and observability.
> - **Durable Saga Log:** Persist `do:<step>` and `undo:<step>` so crashes resume instead of abandoning work.
>
> ### 3. Production Checklist
> - [ ] Make every forward step and every compensation idempotent
> - [ ] Retry compensations with backoff and escalate stuck sagas to humans
> - [ ] Use explicit `PENDING` / `RESERVED` semantic locks for isolation
> - [ ] Set per-step timeouts and an overall saga deadline

---

## Further Reading & Sources

- AWS Prescriptive Guidance, [Saga pattern](https://docs.aws.amazon.com/prescriptive-guidance/latest/modernization-data-persistence/saga-pattern.html) (Step Functions example, when to use, caveats).
- Chris Richardson, [Pattern: Saga](https://microservices.io/patterns/data/saga.html) and *Microservices Patterns* (compensatable, pivot and retriable transactions).
- Hector Garcia-Molina and Kenneth Salem, "Sagas" (SIGMOD 1987).
- Temporal and Camunda documentation on durable workflow execution and saga compensation.

---

## Free PDF Notes

[SD-H-017.pdf](/notes/system-design/SD-H-017.pdf)

---

## Next

Continue with [Lesson 18: Eventual Consistency in Practice](../18-eventual-consistency-in-practice/README.md): conflicts, guarantees and UX.
