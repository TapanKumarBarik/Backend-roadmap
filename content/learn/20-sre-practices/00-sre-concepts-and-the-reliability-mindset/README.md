# SRE Concepts and the Reliability Mindset

<!-- hero: hld -->
**Track 20: SRE Practices · Lesson 1 of 9** · Prerequisites: [12-observability-deep-dive](../../12-observability-deep-dive/README.md), [07-aks](../../07-aks/README.md)

> [!sixty]
> 1. **100% reliability is the wrong target.** Every extra "nine" multiplies infrastructure cost by 5x–10x while freezing engineering velocity; the remaining margin ($100\% - \text{SLO}$) is your **Error Budget**.
> 2. **Reliability and velocity are governed by math, not politics.** When error budget remains, Product ships freely; when budget hits zero, releases pause until stability recovers.
> 3. **Serial dependencies compound failure.** Four synchronous services each at `99.9%` deliver only `99.6%` end-to-end; parallel redundancy (`1 - (1 - A)^n`) rescues critical paths.
> 4. **Cap manual toil at 50%.** Toil is manual, repetitive, automatable operational work scaling linearly with traffic; SREs spend at least half their time engineering automation.
> 5. **MTTR dominates MTBF in cloud-native systems.** Cutting recovery time from 60m to 2m via automated canary rollbacks improves availability 30x more cheaply than trying to prevent every fault.

> [!TIP]
> **The Golden Rule of Site Reliability Engineering:**
> **100% reliability is the wrong target.** Demanding 100% uptime halts engineering velocity, creates paralyzing change-approval bureaucracy, and exponentially inflates infrastructure costs for zero user-perceptible benefit (a user on a 99.5% reliable mobile network cannot perceive a 99.999% backend). Treat the remaining margin—the **Error Budget**—as an engineering asset to be deliberately spent on fast iteration, deployments, and calculated risk.

## Roadmap

Traditional IT operations pit Product ("ship faster") against Ops ("freeze everything"), turning every outage into a political standoff. Site Reliability Engineering replaces subjective arguments with quantitative contracts, dependency math, and automated guardrails.

After this lecture you will be able to:
- Distinguish SRE from traditional operations and DevOps using quantitative SLIs, SLOs, and Error Budgets.
- Calculate end-to-end availability across serial and parallel service dependencies and evaluate the exponential cost of "nines."
- Separate automatable operational toil from enduring engineering work and enforce the 50% toil cap.
- Explain why reducing MTTR via automated rollbacks and blameless post-mortems outperforms manual Change Advisory Boards.

> [!key]
> Treat reliability as a finite currency ($100\% - \text{SLO}$) shared between Product and SRE: spend healthy error budgets on velocity and chaos drills, and cap manual toil at $\le 50\%$ so engineers automate their way out of operational pain.

<!-- play: learn-obs-budget-lab -->

---

## 1. What SRE Is, and What It Isn't

Traditional IT operations suffered from an inherent structural conflict: **Product & Development** teams were incentivized to ship features rapidly (introducing change), while **Sysadmins / Ops** were incentivized to keep systems stable (resisting change). Site Reliability Engineering, pioneered at Google, reconciles this conflict by embedding software engineers into operations and governing both teams with a shared mathematical contract: the **Error Budget**.

SRE is **not** "DevOps with a cooler title," nor is it a 24/7 ticket-triage desk that manually restarts crashed pods. If an SRE team spends all week clicking through dashboards and running manual scripts, the organization is practicing traditional operations under a rebranded name.

| Term | Precise Meaning | Concrete Example |
| :--- | :--- | :--- |
| **SRE** | Applying software engineering principles, automation, and quantitative SLIs/SLOs to infrastructure and operations problems. | Writing a Kubernetes operator in Go to automate database failovers instead of paging a human at 3 AM. |
| **DevOps** | A cultural and organizational philosophy emphasizing shared ownership, CI/CD, and collaboration between Dev and Ops. | Developers writing their own Terraform modules and deploying via GitHub Actions. |
| **Toil** | Manual, repetitive, automatable, tactical operational work that scales linearly with service growth and yields no enduring value. | Manually SSH-ing into servers every Friday to rotate logs or approve routine deployment tickets. |
| **Error Budget** | The exact mathematical inverse of the SLO ($100\% - \text{SLO}$), representing the allowable failure margin before feature freezes trigger. | A 99.9% monthly SLO grants a 0.1% error budget (43.8 minutes of downtime or 1,000 failed requests per 1,000,000). |
| **Blameless Post-Mortem** | A structured incident review assuming engineers acted with good intent, focusing on systemic defenses rather than individual punishment. | Replacing "Alice ran the wrong script" with "Production CLI lacked `--dry-run` confirmation and RBAC guardrails." |

### Why It Matters

1. **Velocity and Reliability Are Coupled, Not Opposed:** Without an error budget, every outage triggers a political battle between Product ("ship faster") and Ops ("freeze everything"). Quantitative SLOs turn emotional debates into deterministic engineering policy.
2. **Infrastructure Cost Scales Exponentially with Nines:** Moving from 99.9% to 99.99% availability often requires multi-region active-active databases, automated consensus, and 10x infrastructure spend—money wasted if your users' cellular network is only 99.5% reliable.
3. **Human Scalability Fails Linearly:** A service growing 10x in traffic cannot be operated by hiring 10x more sysadmins. Only software engineering (capping toil at $\le 50\%$) allows small SRE teams to operate planet-scale systems.

---

## 2. Anatomy: The Reliability Reconciliation Engine & Cost of Nines

The core SRE control loop treats reliability as a finite currency shared between feature velocity and operational stability.

```mermaid
flowchart TD
    Dev["Product & Dev\n(Feature Velocity)"]
    Ops["Reliability Eng\n(SLOs & Guardrails)"]
    Budget["Error Budget\n(99.9% SLO = 0.1% Margin)"]
    Gate["Budget Remaining > 0?"]
    Deploy["Ship Faster &\nChaos Drills"]
    Halt["Feature Freeze:\nFocus on Reliability"]

    Dev -->|Push changes| Budget
    Ops -->|Define guardrails| Budget
    Budget --> Gate
    Gate -->|Yes| Deploy
    Gate -->|No| Halt
```

### The Exponential Cost of "Nines"

Every additional "nine" of availability reduces allowable downtime by a factor of 10, while requiring an order of magnitude more architectural complexity.

| Target SLO | Allowed Downtime / Year | Allowed Downtime / 30d | Typical Monthly Cost Multiplier | Engineering & Architectural Requirements |
| :--- | :--- | :--- | :--- | :--- |
| **99.0% (2 nines)** | 3.65 days | 7.20 hours | 1x (Baseline) | Single region, single AZ, manual failover, nightly backups. |
| **99.9% (3 nines)** | 8.76 hours | 43.2 minutes | 2x – 4x | Multi-AZ load balancing, Kubernetes replicas, automated health checks, rolling deploys. |
| **99.95% (3.5 nines)** | 4.38 hours | 21.6 minutes | 5x – 8x | Automated canary rollbacks, multi-AZ synchronous DB replication, zero-downtime migrations. |
| **99.99% (4 nines)** | 52.6 minutes | 4.32 minutes | 10x – 25x | Multi-region active-active traffic routing, automated DNS/BGP failover, chaos testing. |
| **99.999% (5 nines)** | 5.26 minutes | 25.9 seconds | 50x – 100x+ | Geo-distributed consensus (Paxos/Raft/Spanner), custom hardware, zero human-in-the-loop recovery. |

> [!WARNING]
> **The #1 Trap: Setting an Aspirational 99.999% SLO Without Budgeted Architecture**
> Teams frequently write "99.999% uptime" into executive OKRs while running on a single-region managed Postgres instance whose automated failover alone takes 90 seconds. A single database failover burns **3.5 months** of a five-nines error budget in 90 seconds. Your SLO must never exceed the theoretical availability of your critical-path dependencies.

> [!model]
> Think of an SRE team as **a software engineering team whose product is reliability**: instead of manually turning valves when pipes leak, they build automated pressure regulators (SLOs, canary rollbacks, and self-healing operators) and cap manual valve-turning at 50% of their week.

> [!pitfall]
> **Renaming a traditional 24/7 ticket-triage team "SRE" without capping toil or enforcing Error Budgets.** If engineers spend 80% of their time manually restarting pods and approving deploy tickets, traffic growth will overwhelm them linearly—zero reliability engineering is actually happening.

---

## 3. Mathematical Model: Availability, Compounding Dependencies, and MTTR

SRE replaces intuition with three foundational equations: **Availability**, **Serial Dependency Compounding**, and **Toil Ratio**.

### 1. Time-Based vs. Request-Based Availability

$$A_{\text{time}} = \frac{\text{MTBF}}{\text{MTBF} + \text{MTTR}} \times 100\%, \qquad A_{\text{req}} = \frac{N_{\text{good}}}{N_{\text{total}}} \times 100\%$$

Where $\text{MTBF}$ is Mean Time Between Failures and $\text{MTTR}$ is Mean Time To Recovery (detection + diagnosis + mitigation).

### 2. Serial vs. Parallel Dependency Compounding

If a request must synchronously traverse $k$ independent serial services with availabilities $A_1, A_2, \dots, A_k$, total end-to-end availability is the product:

$$A_{\text{serial}} = \prod_{i=1}^{k} A_i$$

If a component has $n$ independent parallel redundant replicas (any one suffices), total availability improves exponentially:

$$A_{\text{parallel}} = 1 - \prod_{i=1}^{n} (1 - A_i)$$

### Worked Numerical Example

Suppose an API Gateway ($A_1 = 99.95\%$) synchronously calls Auth ($A_2 = 99.95\%$), Billing ($A_3 = 99.90\%$), and Inventory ($A_4 = 99.90\%$).
1. **End-to-End Serial Availability:**
   $$A_{\text{serial}} = 0.9995 \times 0.9995 \times 0.9990 \times 0.9990 = 0.997003 \approx 99.70\%$$
   Even though every individual team hit 99.9%+ SLOs, the user experiences **99.70% availability** (2.16 hours of downtime per 30 days)!
2. **Parallel Redundancy Effect:**
   If Billing runs 2 independent active-active payment providers each at $99.90\%$ availability:
   $$A_{\text{billing, parallel}} = 1 - (1 - 0.9990)^2 = 1 - (0.001)^2 = 0.999999 = 99.9999\%$$
3. **Toil Ratio Bound:**
   $$\text{Toil Ratio} = \frac{T_{\text{toil}}}{T_{\text{total}}} \le 0.50$$
   In a 40-hour workweek, at most 20 hours may be spent on on-call, tickets, and manual ops; at least 20 hours must go to engineering automation.

---

## 4. Metrics & Percentiles

| Metric | Meaning | Alert / Escalate When |
| :--- | :--- | :--- |
| **Availability SLI** | Ratio of successful (`2xx`/`3xx`) requests to total valid requests over a rolling window. | Burn rate $> 14.4\times$ over 1h and 5m windows. |
| **MTTR (Mean Time To Recovery)** | Average elapsed time from incident start to full user-facing recovery. | $\text{MTTR} > 15\text{ min}$ for P1 incidents (breaks 99.95% SLO). |
| **MTTD (Mean Time To Detect)** | Time from failure onset until automated alerting or paging fires. | $\text{MTTD} > 3\text{ min}$ for critical user journeys. |
| **Toil Percentage** | Fraction of SRE sprint hours spent on repetitive, manual, non-enduring tasks. | $> 50\%$ for 2 consecutive sprints (trigger pager handback). |
| **Change Failure Rate (CFR)** | Percentage of production deployments requiring rollback or hotfix. | $\text{CFR} > 15\%$ (indicates missing canary/CI gates). |
| **Deployment Frequency** | Number of production releases per service per week. | Drops to $< 1/\text{week}$ when error budget is $> 50\%$ (over-caution). |

### Worked Example: Calculating Required MTTR for a 99.95% SLO

Suppose your service averages **4 major incidents per year** ($\text{MTBF} \approx 2,190\text{ hours}$). What is the maximum allowable $\text{MTTR}$ to maintain a **99.95% annual SLO** (262.8 minutes of total annual budget)?

$$\text{Max MTTR per Incident} = \frac{262.8\text{ minutes}}{4\text{ incidents}} = 65.7\text{ minutes}$$

If your team relies on manual SSH debugging and 45-minute CI rebuilds for rollbacks, a single incident will easily take 90 minutes, breaching the annual SLO after just 3 incidents. Automated canary rollbacks reduce $\text{MTTR}$ to $< 3$ minutes, giving you headroom for 80+ minor incidents per year.

---

## 5. Compounding & Failure Modes

How do reliability failures compound in real distributed systems? Consider a microservice mesh with **10 synchronous hops** per user request, each boasting **99.9% availability** ($0.1\%$ failure rate):

| Architecture Topology | Per-Hop Availability | Synchronous Hops ($k$) | Effective User Availability | 30-Day Downtime Equivalent |
| :--- | :--- | :--- | :--- | :--- |
| **Monolith (Single Hop)** | 99.90% | 1 | 99.90% | 43.2 minutes |
| **3-Tier Service** | 99.90% | 3 | 99.70% | 2.16 hours |
| **10-Hop Microservice Mesh** | 99.90% | 10 | 99.00% | 7.20 hours |
| **20-Hop Deep Fan-Out** | 99.90% | 20 | 98.02% | 14.26 hours |

Notice the compounding trap: **adding microservices on the synchronous critical path destroys availability.** Furthermore, when one downstream service slows down, synchronous retries without jitter/backoff multiply traffic by $3\times - 10\times$ (retry storms), turning a 99.9% partial brownout into a 0% cascading outage.

---

## 6. Numbers Every Engineer Must Know

| Item | Typical Value | Implication |
| :--- | :--- | :--- |
| **99.9% Monthly Error Budget** | 43.2 minutes (30d) | Maximum total outage time per month before SLA/SLO breach. |
| **99.99% Monthly Error Budget** | 4.32 minutes (30d) | Human reaction time (5–10m) exceeds the entire budget; requires automated failover. |
| **Google SRE Toil Cap** | $\le 50\%$ of SRE time | Above 50%, SRE degenerates into traditional reactive ops with zero automation velocity. |
| **Sustainable On-Call Cap** | $\le 2$ pages / 12h shift | More than 2 pages/shift causes sleep deprivation and human error cascades. |
| **Mobile Network Availability** | 99.0% – 99.5% | Client network drops 1 in 100–200 requests; 5-nines backend is invisible to mobile users. |
| **Automated Canary Rollback** | 60 – 180 seconds | Cuts MTTR by 10x compared to manual git-revert + full CI/CD rebuild. |
| **Graceful Degradation Target** | 100% core path survival | Serving cached recommendations or static defaults preserves checkout when ML services fail. |

---

## 7. Protocol / Mechanism Deep Dive: The SRE Control Loop

SRE operates as a continuous closed-loop feedback system connecting telemetry, error budgets, release gates, and post-mortems.

**State Loop 1: Telemetry to Budget Decision**

```mermaid
stateDiagram-v2
    [*] --> MeasureSLI: Prod Traffic
    MeasureSLI --> EvaluateSLO: 30d Window
    EvaluateSLO --> BudgetHealthy: Budget > 0%
    EvaluateSLO --> BudgetExhausted: Budget <= 0%
```

**State Loop 2: Velocity vs. Reliability Sprint**

```mermaid
stateDiagram-v2
    BudgetHealthy --> FastRelease: Canary & Chaos
    FastRelease --> MeasureSLI: Telemetry
    BudgetExhausted --> FeatureFreeze: Block Deploys
    FeatureFreeze --> ReliabilitySprint: Fix Tech Debt
    ReliabilitySprint --> EvaluateSLO: Outages Age Out
```

| Question | SRE Design Answer |
| :--- | :--- |
| **Who owns the service in production?** | Both Product Dev and SRE share ownership via the Error Budget; if toil exceeds 50% or pages exceed 2/shift, pager rotates back to Dev. |
| **How are risky changes approved?** | Automated canary analysis + error budget gate, NOT a weekly manual Change Advisory Board (CAB) meeting. |
| **What happens during a bad deploy?** | Automated rollback within 2 minutes based on SLI degradation, followed by a blameless post-mortem. |
| **When NOT to use strict SRE?** | Early-stage pre-product-market-fit startups with 100 users: shipping features fast matters far more than 99.99% SLO contracts or dedicated SRE rotations. |

---

## 8. Hierarchical Budgets & Design Rules

| Slice | Rule | Control |
| :--- | :--- | :--- |
| **Critical User Journeys** | Define 2–4 core journeys (Login, Checkout, Search) rather than 50 internal microservice metrics. | API Gateway / Ingress SLI counters. |
| **Dependency Budgeting** | Sum of downstream dependency error budgets must be strictly less than the parent service's error budget. | Architectural design review & circuit breakers. |
| **Release Velocity** | Never bundle 50 commits into a monthly mega-release; ship small, reversible changes daily. | Feature flags + progressive canary rollouts (1% -> 10% -> 50% -> 100%). |
| **Toil Accounting** | Track manual ops hours weekly in sprint retros; reject repetitive manual work. | Jira/Linear `toil` label + 50% engineering floor. |
| **Change Freeze Policy** | Exhausted error budget automatically pauses feature launches (except P0 security CVEs). | CI/CD Prometheus gate check. |

---

## 9. Top Mitigations for Reliability Anti-Patterns

1. **Replace Change Advisory Boards (CABs) with Automated Canaries:** Manual approval meetings slow down releases without catching subtle bugs. Deploy to 1% of traffic, compare SLI error rate and p99 latency against baseline for 10 minutes, and auto-rollback on regression.
2. **Decouple Synchronous Dependencies with Circuit Breakers & Fallbacks:** Never let a non-critical service (e.g., personalized recommendations) block a critical path (e.g., checkout). Wrap calls in timeouts, circuit breakers, and cached/static fallbacks.
3. **Enforce Idempotency & Bounded Retries with Exponential Backoff + Jitter:** Unbounded immediate retries amplify partial failures into total outages. Cap retries at 2–3 attempts with full jitter.
4. **Automate Every Runbook Step:** If an engineer has to run the same 5 `kubectl` or SQL commands twice during incidents, turn them into a tested, idempotent CLI tool or Kubernetes operator.
5. **Practice GameDays & Chaos Engineering Within the Error Budget:** Deliberately inject pod kills, network latency, and zone failures during business hours when the budget is healthy so failures are rehearsed, not novel.
6. **Institutionalize Blameless Post-Mortems with Tracked Action Items:** Every P1/P2 incident produces a post-mortem within 48 hours with concrete, prioritized engineering action items (not "be more careful").

---

## 10. Production Reference / War Story: The 100% Uptime Mirage (`INC-4011`)

```text
INCIDENT SUMMARY: INC-4011
SEVERITY: P1 - Organizational Paralysis and Security Breach
IMPACT: Zero product releases for 9 months; 14 senior engineers resigned; 14-day regulatory offline outage.
ROOT CAUSE: Executive mandate demanding "100% Zero-Failure Availability" without an error budget.
```

### The Incident Flow

**Phase 1: 100% Uptime Mandate Freezes Patches**

```mermaid
sequenceDiagram
    autonumber
    participant Exec as Exec Leadership
    participant CAB as Change Board
    participant Dev as Product Eng

    Exec->>CAB: Mandate: 100% uptime (zero outages)
    Note over CAB: 4-week reviews + 12 VP signatures
    Dev->>CAB: Submit critical OpenSSL patch
    CAB-->>Dev: Rejected (too risky for uptime)
```

**Phase 2: Unpatched CVE Breach**

```mermaid
sequenceDiagram
    autonumber
    participant Hacker as Threat Actor
    participant App as Core Banking
    participant Exec as Exec & Dev

    Note over App: 9 months with zero releases
    Hacker->>App: Exploit 9-month-old public CVE
    Note over App: DB breach -> 14-day forced shutdown
    Exec->>App: Why did 100% uptime cause a 2-week outage?
```

### Root Cause & Fix

- **The Fallacy:** Leadership equated "zero deployments" with "zero risk." By banning change to protect a fictional 100% uptime target, software rotted in place, security patches stalled, and deployment muscle memory atrophied.
- **The SRE Transformation:**
  1. Abandoned 100% uptime; established an explicit **99.95% SLO** (21.6 minutes of allowed downtime per 30 days).
  2. Replaced the 12-signature CAB with automated CI/CD canary rollouts and 2-minute automated rollbacks.
  3. Granted an explicit **Security CVE Fast-Track** in the Error Budget Policy so critical patches ship within hours.

---

## 11. Multi-Language Production Code Tabs: Error Budget & Dependency Compounding Calculator

Use these zero-dependency implementations to compute allowable downtime, error budget burn, and serial/parallel dependency availability.

````carousel
```go
// error_budget.go
package main

import (
	"fmt"
	"math"
	"time"
)

type SLOReport struct {
	TargetSLO          float64
	WindowDuration     time.Duration
	TotalAllowedDown   time.Duration
	ActualDowntime     time.Duration
	BudgetRemainingPct float64
	BudgetBurnedPct    float64
}

func CalculateErrorBudget(targetSLO float64, windowDays int, actualDown time.Duration) SLOReport {
	windowDuration := time.Duration(windowDays) * 24 * time.Hour
	unavailabilityFraction := (100.0 - targetSLO) / 100.0
	totalAllowedDown := time.Duration(float64(windowDuration) * unavailabilityFraction)

	burnedFraction := float64(actualDown) / float64(totalAllowedDown)
	burnedPct := burnedFraction * 100.0
	remainingPct := 100.0 - burnedPct

	return SLOReport{
		TargetSLO:          targetSLO,
		WindowDuration:     windowDuration,
		TotalAllowedDown:   totalAllowedDown,
		ActualDowntime:     actualDown,
		BudgetRemainingPct: remainingPct,
		BudgetBurnedPct:    burnedPct,
	}
}

func SerialAvailability(hops []float64) float64 {
	total := 1.0
	for _, a := range hops {
		total *= (a / 100.0)
	}
	return total * 100.0
}

func ParallelAvailability(replicaAvail float64, count int) float64 {
	failProb := 1.0 - (replicaAvail / 100.0)
	return (1.0 - math.Pow(failProb, float64(count))) * 100.0
}

func main() {
	report := CalculateErrorBudget(99.9, 30, 18*time.Minute)
	fmt.Printf("Target SLO: %.2f%% | Allowed Down: %v | Actual: %v\n",
		report.TargetSLO, report.TotalAllowedDown, report.ActualDowntime)
	fmt.Printf("Budget Burned: %.1f%% | Remaining: %.1f%%\n",
		report.BudgetBurnedPct, report.BudgetRemainingPct)

	serial := SerialAvailability([]float64{99.95, 99.95, 99.90, 99.90})
	parallel := ParallelAvailability(99.90, 2)
	fmt.Printf("4-Hop Serial Availability: %.4f%% | 2-Replica Parallel: %.6f%%\n", serial, parallel)
}
```
<!-- slide -->
```typescript
// error_budget.ts
interface BudgetCalculation {
  targetSlo: number;
  windowDays: number;
  totalRequests: number;
  failedRequests: number;
  sliActual: number;
  budgetTotal: number;
  budgetRemaining: number;
  isBreached: boolean;
}

export function evaluateErrorBudget(
  targetSloPct: number,
  windowDays: number,
  totalRequests: number,
  failedRequests: number
): BudgetCalculation {
  const allowedErrorRate = (100 - targetSloPct) / 100;
  const actualErrorRate = failedRequests / totalRequests;
  const sliActual = (1 - actualErrorRate) * 100;

  const budgetTotal = Math.floor(totalRequests * allowedErrorRate);
  const budgetRemaining = budgetTotal - failedRequests;

  return {
    targetSlo: targetSloPct,
    windowDays,
    totalRequests,
    failedRequests,
    sliActual: Number(sliActual.toFixed(4)),
    budgetTotal,
    budgetRemaining,
    isBreached: budgetRemaining < 0,
  };
}

export function serialAvailability(hopsPct: number[]): number {
  const product = hopsPct.reduce((acc, pct) => acc * (pct / 100), 1);
  return Number((product * 100).toFixed(4));
}

const report = evaluateErrorBudget(99.95, 30, 10_000_000, 3_200);
console.log(JSON.stringify(report, null, 2));
console.log("Serial 4-hop SLO:", serialAvailability([99.95, 99.95, 99.9, 99.9]), "%");
```
<!-- slide -->
```python
# error_budget.py
from dataclasses import dataclass
from datetime import timedelta
from math import prod


@dataclass
class ErrorBudgetAssessment:
    target_slo: float
    window_days: int
    allowed_downtime: timedelta
    actual_downtime: timedelta
    budget_burned_pct: float
    status: str


def assess_budget(target_slo: float, window_days: int, downtime_minutes: float) -> ErrorBudgetAssessment:
    total_window_minutes = window_days * 24 * 60
    allowed_downtime_minutes = total_window_minutes * ((100.0 - target_slo) / 100.0)
    burned_pct = (downtime_minutes / allowed_downtime_minutes) * 100.0

    if burned_pct >= 100.0:
        status = "FREEZE_RELEASES"
    elif burned_pct >= 80.0:
        status = "WARNING_HIGH_BURN"
    else:
        status = "HEALTHY"

    return ErrorBudgetAssessment(
        target_slo=target_slo,
        window_days=window_days,
        allowed_downtime=timedelta(minutes=allowed_downtime_minutes),
        actual_downtime=timedelta(minutes=downtime_minutes),
        budget_burned_pct=round(burned_pct, 2),
        status=status,
    )


def serial_availability(hops_pct: list[float]) -> float:
    return round(prod(h / 100.0 for h in hops_pct) * 100.0, 4)


if __name__ == "__main__":
    result = assess_budget(target_slo=99.9, window_days=30, downtime_minutes=25)
    print(f"SLO: {result.target_slo}% | Allowed Down: {result.allowed_downtime}")
    print(f"Burned: {result.budget_burned_pct}% | Policy Action: {result.status}")
    print(f"4-Hop Serial Availability: {serial_availability([99.95, 99.95, 99.9, 99.9])}%")
```
<!-- slide -->
```csharp
// ErrorBudget.cs
using System;
using System.Linq;

public record ErrorBudgetReport(
    double TargetSlo,
    TimeSpan AllowedDowntime,
    TimeSpan ActualDowntime,
    double BurnedPct,
    double RemainingPct,
    string PolicyStatus
);

public static class SreCalculator
{
    public static ErrorBudgetReport AssessBudget(double targetSloPct, int windowDays, double downtimeMinutes)
    {
        double totalMinutes = windowDays * 24.0 * 60.0;
        double allowedMinutes = totalMinutes * ((100.0 - targetSloPct) / 100.0);
        double burnedPct = (downtimeMinutes / allowedMinutes) * 100.0;
        double remainingPct = 100.0 - burnedPct;

        string status = burnedPct >= 100.0 ? "FREEZE_RELEASES"
                      : burnedPct >= 80.0  ? "WARNING_HIGH_BURN"
                      : "HEALTHY";

        return new ErrorBudgetReport(
            targetSloPct,
            TimeSpan.FromMinutes(allowedMinutes),
            TimeSpan.FromMinutes(downtimeMinutes),
            Math.Round(burnedPct, 2),
            Math.Round(remainingPct, 2),
            status
        );
    }

    public static double SerialAvailability(params double[] hopsPct)
    {
        double product = hopsPct.Aggregate(1.0, (acc, h) => acc * (h / 100.0));
        return Math.Round(product * 100.0, 4);
    }

    public static void Main()
    {
        var report = AssessBudget(99.9, 30, 18.0);
        Console.WriteLine($"SLO: {report.TargetSlo}% | Allowed: {report.AllowedDowntime} | Burned: {report.BurnedPct}% | Status: {report.PolicyStatus}");
        Console.WriteLine($"Serial 4-Hop: {SerialAvailability(99.95, 99.95, 99.90, 99.90)}%");
    }
}
```
````

---

## 12. Hands-On CLI Verification Workflows

Verify how Prometheus calculates actual availability against an SLO target from raw telemetry, and inspect Kubernetes deployment readiness.

### Step 1: Query Rolling 30-Day Availability via PromQL

```bash
curl -s -G "http://localhost:9090/api/v1/query" \
  --data-urlencode 'query=sum(rate(http_requests_total{status!~"5.."}[30d])) / sum(rate(http_requests_total[30d])) * 100'
```

**Expected Output:**
```json
{
  "status": "success",
  "data": {
    "resultType": "vector",
    "result": [
      {
        "metric": {},
        "value": [1712498200.123, "99.93821948291"]
      }
    ]
  }
}
```

### Step 2: Query Remaining Error Budget Percentage (99.9% SLO)

```bash
curl -s -G "http://localhost:9090/api/v1/query" \
  --data-urlencode 'query=(1 - (sum(rate(http_requests_total{status=~"5.."}[30d])) / sum(rate(http_requests_total[30d])))) / (1 - 0.999)'
```

A value of `0.3821` indicates that **38.2% of the monthly error budget remains**—releases may proceed safely.

### Step 3: Quick Serial Availability Check in Python One-Liner

```bash
python3 -c "import math; hops=[0.9995, 0.9995, 0.999, 0.999]; print(f'Composite: {math.prod(hops)*100:.4f}%')"
```

---

## 13. Common Mistakes to Avoid

1. **Treating 100% Uptime as an Engineering Goal:** Guarantees paralysis, huge infra bills, and delayed security patches.
2. **Conflating Internal SLOs with Legal SLAs:** Always keep your internal SLO stricter than your external SLA (e.g., 99.95% SLO vs. 99.9% SLA) so you react before owing customer refunds.
3. **Ignoring Dependency Math:** Promising a 99.99% SLO when your service synchronously depends on a 99.9% third-party payment API is mathematically impossible without a fallback.
4. **Accepting Unbounded Toil:** Letting SREs spend 80% of their time on manual tickets and pod restarts destroys the team's ability to build automation.
5. **Punishing Engineers for Production Mistakes:** Blameful post-mortems cause engineers to hide errors instead of exposing systemic gaps.
6. **Using Mean Latency Instead of Percentiles:** Averages hide the worst 1%–5% of user experiences where timeouts actually happen.
7. **Skipping Automated Rollbacks:** Relying on a 30-minute manual CI rebuild to revert a bad deploy multiplies MTTR by 10x.

---

## 14. Key Terms Glossary

| Key Term | Definition |
| :--- | :--- |
| **SRE (Site Reliability Engineering)** | Discipline of applying software engineering to infrastructure and operations problems. |
| **SLI (Service Level Indicator)** | Quantitative measure of service behavior from the user's perspective (e.g., success ratio). |
| **SLO (Service Level Objective)** | Internal target value or range for an SLI over a rolling window (e.g., 99.9% over 30d). |
| **SLA (Service Level Agreement)** | External legal contract with customers specifying penalties if reliability drops below a threshold. |
| **Error Budget** | Allowable failure margin ($100\% - \text{SLO}$) used to balance feature velocity and stability. |
| **Toil** | Manual, repetitive, automatable, tactical operational work scaling linearly with service size. |
| **MTBF** | Mean Time Between Failures; average operational uptime between consecutive incidents. |
| **MTTR** | Mean Time To Recovery; average time from incident onset to full mitigation. |
| **Blameless Post-Mortem** | Incident analysis focused on systemic causes and safeguards rather than blaming individuals. |
| **Canary Deployment** | Progressive rollout to a small traffic slice (1%–5%) to validate SLIs before full release. |

---

## 15. System Design & SRE Interview Questions & Answers

### Basic Conceptual Questions

<details>
<summary><strong>Q1: Why is 100% reliability almost always the wrong target? [BASIC]</strong></summary>

1. **Diminishing User Returns:** A mobile user on a 99.5% reliable cellular network cannot perceive the difference between a 99.9% and 99.999% backend.
2. **Exponential Cost:** Each extra nine multiplies infrastructure and engineering complexity by roughly 10x.
3. **Zero Innovation Margin:** With 0% error budget, any risky deployment, migration, or experiment is forbidden, stalling product velocity and delaying security patches.
</details>

<details>
<summary><strong>Q2: What is the difference between SRE and DevOps? [BASIC]</strong></summary>

DevOps is a broad cultural philosophy promoting collaboration and shared ownership between Dev and Ops ("you build it, you run it"). SRE is a concrete, prescriptive engineering implementation of that philosophy: it defines quantitative SLIs/SLOs, governs releases with Error Budgets, caps operational toil at 50%, and mandates blameless post-mortems.
</details>

<details>
<summary><strong>Q3: What qualifies as "toil" vs. "engineering work"? [BASIC]</strong></summary>

Toil is work that is **manual, repetitive, automatable, tactical, devoid of enduring value**, and scales linearly with service growth (e.g., manually provisioning user accounts or restarting stuck pods). Engineering work produces permanent software artifacts, automation, or architectural improvements that reduce future toil. Note: routine team meetings or 1:1s are overhead, not toil.
</details>

<details>
<summary><strong>Q4: Why does Google SRE cap toil at 50%? [BASIC]</strong></summary>

If an SRE team spends more than 50% of its time on manual operations, it lacks the engineering capacity to automate away the root causes of that toil. As traffic grows, the team will drown in tickets, burn out, and eventually fail to maintain reliability. The 50% engineering floor ensures the team continuously builds self-healing systems.
</details>

### Scenario-Based Architecture Questions

<details>
<summary><strong>Q5: How does an Error Budget resolve political disputes between Product and Infrastructure teams? [SCENARIO]</strong></summary>

Before incidents occur, Product and SRE leadership sign an Error Budget Policy. When >20% of the 30-day budget remains, Product has full authority to ship features rapidly. When unexpected outages deplete the budget to $\le 0\%$, the policy automatically pauses non-critical feature releases and redirects engineering sprints to reliability hardening until the rolling window recovers. Neither side has to argue subjectively—the math decides.
</details>

<details>
<summary><strong>Q6: Your service has a 99.95% SLO, but it synchronously calls a third-party payment API with a 99.9% SLA. What do you do? [SCENARIO]</strong></summary>

Mathematically, a synchronous dependency on a 99.9% service caps your maximum availability at $\le 99.9\%$, making a 99.95% SLO impossible without architectural decoupling. Solutions:
1. Integrate a secondary payment provider (active-active failover): two 99.9% providers yield $1 - 0.001^2 = 99.9999\%$ composite availability.
2. Queue non-immediate payments asynchronously with durable retries.
3. Lower your external SLO to match the critical-path reality.
</details>

<details>
<summary><strong>Q7: Why is "Human Error" rejected as a root cause in SRE post-mortems? [SCENARIO]</strong></summary>

Humans are fallible; telling engineers to "be more careful" does not prevent future outages. In SRE, human error is the **starting point** of the investigation:
- Why did the production CLI allow a destructive command without `--dry-run` or confirmation?
- Why did CI/CD not reject the invalid config?
- Why did automated canary checks not roll back the bad deploy in 2 minutes?
Systems must be engineered so a single human mistake cannot cause a catastrophic outage.
</details>

<details>
<summary><strong>Q8: Your service finished the quarter with 100% of its error budget unspent. Is that a success? [SCENARIO]</strong></summary>

No—it signals over-caution or over-provisioning. An untouched error budget means the team likely delayed valuable features, added excessive manual QA gates, or avoided necessary database migrations and chaos testing. SREs should deliberately spend healthy error budgets on faster iteration and resilience drills.
</details>

### Advanced & Tricky Interview Questions

<details>
<summary><strong>Q9: How do you design an SRE reliability model for a system with 15 synchronous microservice hops? [TRICKY]</strong></summary>

With 15 hops at 99.9% each, composite availability drops to $0.999^{15} \approx 98.51\%$ (10.7 hours of downtime/month). You must:
1. Flatten the call graph by consolidating chatty microservices or using read-through caches/materialized views.
2. Classify dependencies as **hard** (checkout fails) vs. **soft** (recommendations, analytics). Wrap soft dependencies in tight timeouts (e.g., 50ms), circuit breakers, and graceful fallbacks so their failures do not enter the critical-path availability product.
3. Move non-interactive side effects (emails, webhooks, billing ledger sync) to asynchronous message queues.
</details>

<details>
<summary><strong>Q10: Explain how MTTR dominates availability more than MTBF in cloud-native architectures. [TRICKY]</strong></summary>

In large distributed systems, hardware and network faults happen constantly (reducing MTBF is expensive and hits diminishing returns). However, $A = \text{MTBF} / (\text{MTBF} + \text{MTTR})$. Cutting $\text{MTTR}$ from 60 minutes to 2 minutes via automated canary rollbacks and self-healing Kubernetes probes improves availability by **30x** for a given failure rate—at a fraction of the cost of trying to prevent every failure.
</details>

<details>
<summary><strong>Q11: What happens when an SRE team becomes a "gatekeeper" that manually approves every production deploy? [TRICKY]</strong></summary>

It recreates the exact Change Advisory Board (CAB) bottleneck SRE was invented to eliminate. Manual deploy approvals are pure toil, create an adversarial relationship with developers, encourage batching large risky releases together, and destroy deployment muscle memory. SREs should build automated CI/CD guardrails (tests, canaries, error budget checks) and let developers deploy autonomously.
</details>

<details>
<summary><strong>Q12: How do you handle a P0 security vulnerability when the 30-day error budget is already exhausted? [TRICKY]</strong></summary>

Every mature Error Budget Policy includes an explicit **Emergency Security / CVE Exception**. An unpatched Remote Code Execution (RCE) or data-exfiltration flaw poses existential business risk far outweighing transient availability downtime. Security hotfixes bypass the feature freeze under expedited peer review and canary rollout.
</details>

---

> [!cheatsheet] SRE Concepts & Reliability Mindset — Master Cheat Sheet
> ### 1. Core Equations & Bounds
> - `A_time = MTBF / (MTBF + MTTR)` — Time-based availability (MTTR dominates in cloud-native)
> - `A_req = Good Events / Total Valid Events` — Request-based availability
> - `A_serial = Product(A_1 * A_2 * ... * A_k)` — Synchronous serial dependency compounding
> - `A_parallel = 1 - Product(1 - A_i)` — Parallel active-active redundancy
> - `Toil Ratio <= 50%` — Minimum 50% of SRE time reserved for engineering automation
>
> ### 2. The Nines (30-Day Window)
> - `99.0%` -> `7.20 hours` | `99.9%` -> `43.2 minutes`
> - `99.95%` -> `21.6 minutes` | `99.99%` -> `4.32 minutes`
> - `99.999%` -> `25.9 seconds` (requires multi-region active-active consensus)
>
> ### 3. SRE Operating Checklist
> - [ ] Define user-centric SLIs and realistic SLOs bounded by critical-path dependencies
> - [ ] Govern releases with a deterministic Error Budget policy (with CVE hotfix exception)
> - [ ] Track and cap manual toil at `<= 50%` of sprint capacity
> - [ ] Run blameless post-mortems that fix systemic guardrails instead of blaming people

---

## Interview questions

> [!interview]
> **Why is 100% reliability the wrong target for almost every software system?**  
> Each additional "nine" requires exponentially more architectural complexity (multi-region active-active, consensus, zero-downtime everything) while leaving zero error budget for deployments or chaos testing. Meanwhile, users on a 99.5% mobile network cannot perceive the difference between 99.99% and 99.999%.

> [!interview]
> **Your service has a 99.95% SLO, but it synchronously calls a third-party payment API with a 99.9% SLA. What do you do?**  
> Serial dependencies multiply (`A_total <= 99.9%`), making a 99.95% SLO mathematically impossible on that critical path. You must either add a second active-active payment provider (`1 - 0.001^2 = 99.9999%`), move non-immediate payments to an asynchronous queue, or lower your SLO to match reality.

> [!interview]
> **What distinguishes operational toil from general engineering overhead, and why does Google SRE cap toil at 50%?**  
> Toil is manual, repetitive, automatable, tactical work that scales linearly with service growth and produces no enduring value (unlike meetings or 1:1s, which are overhead). Capping toil at 50% guarantees engineers have enough sprint capacity to build automation that eliminates the root causes of toil.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question SRE Concepts & Reliability Mindset Quiz](/practice/quiz/learn-sre-00-concepts-reliability-mindset/).

<details>
<summary><strong>1. What is the mathematical definition of an Error Budget?</strong></summary>

`100% - SLO` — the allowable margin of unreliability over a rolling window before feature freezes trigger.
</details>

<details>
<summary><strong>2. If 4 synchronous serial services each have 99.9% availability, what is their composite availability?</strong></summary>

`0.999^4 ≈ 99.60%` (about 2.88 hours of downtime per 30 days).
</details>

<details>
<summary><strong>3. How much downtime per 30-day month does a 99.99% SLO allow?</strong></summary>

`43,200 * 0.0001 = 4.32 minutes`.
</details>

<details>
<summary><strong>4. Why does reducing MTTR improve availability more cost-effectively than trying to maximize MTBF?</strong></summary>

Hardware and network faults are inevitable at scale; cutting MTTR from 60 minutes to 2 minutes via automated canary rollbacks improves `MTBF / (MTBF + MTTR)` by 30x for a fraction of the cost of preventing every fault.
</details>

<details>
<summary><strong>5. Is finishing a quarter with 100% of your error budget unspent a sign of SRE success?</strong></summary>

No — it usually indicates over-caution, slow feature delivery, or over-provisioned infrastructure. Healthy teams deliberately spend their budget on releases and chaos drills.
</details>

<details>
<summary><strong>6. What happens to an Error Budget feature freeze when a critical P0 CVE security vulnerability is discovered?</strong></summary>

Mature Error Budget Policies include an explicit Emergency Security / CVE Exception allowing the security hotfix to deploy immediately under expedited review and canary rollout.
</details>

---

## Summary

- **Reliability has an optimal target, not a maximum:** Use `Error Budget = 100% - SLO` to balance feature velocity and stability objectively.
- **Dependency math sets your ceiling:** Serial hops multiply failure rates; parallel redundancy (`1 - (1 - A)^n`) and async decoupling raise composite availability.
- **Automate or drown:** Keep manual, linear-scaling toil at `<= 50%` so SREs build enduring self-healing systems.
- **Optimize for fast recovery:** Automated canary rollbacks and blameless post-mortems slash MTTR far more effectively than manual Change Advisory Boards.
- **Next:** Move to [01-slis-and-slos](../01-slis-and-slos/README.md) to define user-centric Service Level Indicators and Objectives.

---

## Further Reading & Sources

- **Beyer, Jones, Petoff, Murphy** — *Site Reliability Engineering: How Google Runs Production Systems* (O'Reilly), Chapters 1–4.
- **Beyer, Murphy, Rensin, Kawahara, Thorne** — *The Site Reliability Workbook* (O'Reilly), Implementing SLOs & Error Budgets.
- **Google Cloud Architecture Center** — *SRE Principles and Practices*.
- **Martin Kleppmann** — *Designing Data-Intensive Applications* (O'Reilly), Chapter 1: Reliable, Scalable, and Maintainable Applications.

---

## Next

Continue to **[01-slis-and-slos](../01-slis-and-slos/README.md)** to master the mathematics and architecture of Service Level Indicators and Service Level Objectives.
