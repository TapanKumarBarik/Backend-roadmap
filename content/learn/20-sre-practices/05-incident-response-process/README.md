# The Incident Response Process and Command System

> **Difficulty**: Intermediate | **Estimated Time**: 35m | **Hands-On**: Operations & Process
> **Prerequisites:** [04-on-call-in-depth](../04-on-call-in-depth/README.md)

> [!NOTE]
> **In one line:** The Incident Command System (ICS) replaces chaotic war rooms with strict role separation—an Incident Commander who never touches a keyboard, a Technical Lead who directs diagnostics, and a Communications Lead who shields responders from stakeholders—so service is restored before root-cause debugging begins.

> [!TIP]
> **The First Law of Incident Management:**
> **Mitigate first, debug later.** When your production system is down, your job is not to diagnose why the code failed; your sole objective is to **restore service to users as quickly as possible** (roll back the deployment, scale replicas, divert traffic, or activate feature flag circuit breakers). Deep root-cause investigation is deferred entirely to the blameless post-mortem.

---

## 1. What Incident Command Is, and What It Isn't

In unstructured outages, 20 engineers enter a conference call, debate theories simultaneously, execute contradictory terminal commands, and get interrupted every 3 minutes by executives asking for ETAs. SRE resolves this chaos using the **Incident Command System (ICS)**, an organizational framework adapted from emergency services and wildland firefighting.

| Term | Precise Meaning | Example |
| :--- | :--- | :--- |
| **Incident Commander (IC)** | Single operational authority who holds the baton, delegates tasks, manages the clock, and makes all go/no-go calls. Never types commands. | Declares SEV-1, assigns TL and CL, approves `kubectl rollout undo`, enforces 15-minute status checkpoints. |
| **Technical Lead (TL)** | Senior engineer who directs technical diagnostics, assigns hypotheses to investigators, and verifies mitigation safety. | Directs Eng-1 to check Postgres locks and Eng-2 to prepare the v41 rollback. |
| **Communications Lead (CL)** | Owns all internal executive updates and external Status Page bulletins, shielding the IC and TL from interruptions. | Posts 15-minute updates to `#ops-incidents-broadcast` and updates `status.example.com`. |
| **Incident Scribe** | Records the canonical timeline, dashboard screenshots, hypothesis outcomes, and every production CLI command executed. | Logs `14:28 UTC - TL executed kubectl rollout undo` into the incident doc. |
| **Mitigation** | Any reversible action that stops user-facing SLO burn without necessarily fixing the underlying bug. | Rolling back revision 42, tripping a circuit breaker, or shedding non-critical traffic. |

### Why It Matters

1. **Eliminates Conflicting Interventions:** Two engineers running uncoordinated fixes (e.g., dropping an index while restarting pods) turn a 10-minute outage into a 4-hour data corruption event.
2. **Protects Cognitive Bandwidth:** Separating executive communication (CL) from technical triage (TL) and command oversight (IC) prevents context-switching delays during high-stress outages.
3. **Compresses MTTR:** Pre-agreed severity tiers, dedicated Slack war rooms, and a "rollback first" bias cut Mean Time to Mitigate (MTTM) by 60–80%.

---

## 2. Anatomy: The Incident Command System (ICS) & Lifecycle

```mermaid
flowchart TD
    subgraph IncidentCommand["The Incident Command Hierarchy"]
        IC["Incident Commander - Holds baton, delegates tasks, NEVER types"]
        TL["Technical Lead - Directs diagnostics, verifies mitigation"]
        CL["Communications Lead - Updates Status Page, shields IC"]
        Scribe["Incident Scribe - Records timeline and CLI commands"]
    end

    IC --> TL
    IC --> CL
    IC --> Scribe

    TL --> EngA["Engineer 1 - Check Database Locks"]
    TL --> EngB["Engineer 2 - Prepare Rollback PR"]
```

### Severity Classification Matrix

| Severity | Customer Impact | Paging Scope | Executive Update Cadence | Public Status Page |
| :--- | :--- | :--- | :--- | :--- |
| **SEV-1 (Critical)** | Core business functionality down for all or a large percentage of users (e.g., checkout broken, data loss risk). | PagerDuty pages IC, TL, CL, and team on-calls immediately. | Every **15 minutes**. | Updated immediately (`Major Outage`). |
| **SEV-2 (High)** | Major feature degraded, or significant subset of users impacted (e.g., search broken, but checkout works). | Primary on-call paged; secondary on standby. | Every **30 minutes**. | Updated if customer-visible (`Degraded Performance`). |
| **SEV-3 (Moderate)** | Non-critical bug or internal tool failure; business operational with workaround. | Normal business hours; Jira ticket or Slack message. | At incident close. | None. |

> [!WARNING]
> **The #1 Trap: The Typing Incident Commander.**
> The moment the IC opens a terminal and starts debugging code, they lose situational awareness: they stop listening to team updates, fail to notice contradictory commands, and lose track of the clock. **Rule:** If the IC must debug, they must explicitly hand off the IC baton first (`"I am handing IC to @carol so I can investigate Postgres"`).

---

## 3. Mathematical Model: MTTD, MTTM, MTTR & Burn-Rate Cost

Incident response speed directly governs how much of your monthly **Error Budget** survives an outage.

### Core Reliability Time Equations

$$\text{MTTR} = \text{MTTD} + \text{MTTA} + \text{MTTM} + \text{MTTV}$$

Where:
- $\text{MTTD}$ = Mean Time to Detect (failure starts $\to$ alert fires)
- $\text{MTTA}$ = Mean Time to Acknowledge (alert fires $\to$ on-call engages)
- $\text{MTTM}$ = Mean Time to Mitigate (on-call engages $\to$ service restored)
- $\text{MTTV}$ = Mean Time to Verify (stability window before stand-down)

Long-run steady-state availability $A$ depends on Mean Time Between Failures ($\text{MTBF}$) and $\text{MTTR}$:

$$A = \frac{\text{MTBF}}{\text{MTBF} + \text{MTTR}}$$

The fraction of a 30-day ($43,200$-minute) error budget consumed by an incident of duration $\Delta t$ minutes with error rate $e_{\text{inc}}$ against target $\text{SLO}$ is:

$$\text{Budget Consumed} = \frac{\Delta t \cdot e_{\text{inc}}}{(1 - \text{SLO}) \cdot T_{\text{window}}}$$

### Worked Numerical Example

Suppose a checkout service has a **99.9% monthly availability SLO** ($1 - \text{SLO} = 0.001$, total monthly budget $= 43.2$ error-minutes at 100% failure). A bad deploy causes a **15% error rate** ($e_{\text{inc}} = 0.15$).

- **With Chaos (No ICS):** $\text{MTTD} = 5\text{m}$, $\text{MTTA} = 4\text{m}$, $\text{MTTM} = 51\text{m}$ $\implies \Delta t = 60\text{m}$:
  $$\text{Budget Consumed} = \frac{60 \times 0.15}{0.001 \times 43200} = \frac{9.0}{43.2} = 20.83\% \text{ of monthly budget}$$
- **With ICS (Mitigate First):** $\text{MTTD} = 1\text{m}$, $\text{MTTA} = 1\text{m}$, $\text{MTTM} = 4\text{m}$ $\implies \Delta t = 6\text{m}$:
  $$\text{Budget Consumed} = \frac{6 \times 0.15}{43.2} = \frac{0.9}{43.2} = 2.08\% \text{ of monthly budget}$$

Structured Incident Command reduces budget burn by **10x**—turning a feature-freeze catastrophe into a minor blip.

---

## 4. Metrics & Percentiles

| Metric | Meaning | Alert / Escalation When |
| :--- | :--- | :--- |
| **MTTD (p95)** | 95th percentile time from fault injection to alert firing. | $> 3\text{ min}$ for SEV-1 burn-rate alerts. |
| **MTTA (p95)** | 95th percentile time from page dispatch to responder ack. | $> 5\text{ min}$ (triggers secondary escalation). |
| **MTTM (p95)** | 95th percentile time from ack to SLO restoration. | $> 15\text{ min}$ (requires mandatory IC handoff / exec page). |
| **Incident Concurrency** | Number of simultaneous active SEV-1/SEV-2 incidents. | $\ge 2$ active SEV-1s (freeze all non-emergency deploys). |
| **Rollback Ratio** | % of deploy-triggered incidents mitigated via rollback vs. fix-forward. | $< 80\%$ (indicates dangerous fix-forward culture). |

### Worked Example: Escalation Clock Budget

In a SEV-1 outage, an IC enforces strict **15-minute decision boxes**:
- **T+0 to T+5m:** Triage, assign IC/TL/CL, check recent deploys/flags.
- **T+5m to T+10m:** Execute lowest-risk mitigation (rollback or traffic shed).
- **T+10m to T+15m:** If metrics have not improved, IC triggers **parallel escalation** (page database/network specialists) and updates executives via CL.

---

## 5. Compounding & Failure Modes

When an incident lingers without mitigation, failure modes compound non-linearly:

1. **Retry Storms:** Client SDKs retry failed 500s 3x, multiplying incoming QPS by **3–4x** and turning a partial degradation into total cluster collapse.
2. **Connection Pool Exhaustion:** Slow downstream queries hold threads open; upstream API pods exhaust worker pools within 60 seconds.
3. **Responder Fatigue & Handoff Loss:** After **4 hours**, responder error rates triple. Without scheduled IC shift handoffs every 4–6 hours, responders introduce secondary outages (like dropping production indexes).

---

## 6. Numbers Every Engineer Must Know

| Item | Typical | Implication |
| :--- | :--- | :--- |
| **SEV-1 Triage Target** | $< 5\text{ min}$ | Dedicated Slack channel + IC/TL/CL assigned within 5 minutes. |
| **SEV-1 Update Cadence** | $15\text{ min}$ | CL posts executive/status update every 15m even if "still investigating". |
| **Stability Verification** | $15\text{ min}$ | Wait 15 consecutive minutes of green SLIs before standing down. |
| **Max IC Shift Length** | $4 - 6\text{ hours}$ | Mandatory warm handoff to fresh IC/TL to prevent fatigue errors. |
| **Recent-Change Lookback** | $60\text{ min}$ | 70–85% of outages are caused by a change in the last 60 minutes. |
| **Post-Mortem Window** | $24 - 48\text{ hours}$ | Draft timeline while logs, dashboards, and memory are fresh. |

---

## 7. Protocol Deep Dive: The 4-Phase Incident Lifecycle

```mermaid
flowchart LR
    Phase1["1. Triage and Declare - Assess blast radius, assign IC/TL/CL, open channel"] -->
    Phase2["2. Mitigate - Roll back deploy, divert traffic, verify SLO recovery"] -->
    Phase3["3. Resolve and Demobilize - Verify health 15m, stand down, archive logs"] -->
    Phase4["4. Blameless Post-Mortem - Timeline, 5 Whys, action item tickets"]
```

### Role & Action Matrix

| Question | Answer |
| :--- | :--- |
| **Who can declare an incident?** | **Anyone.** Never punish a false-positive declaration; late declarations are far costlier. |
| **Can the IC execute `kubectl`?** | **No.** The IC commands and approves; the TL or delegated engineers execute. |
| **Rollback vs. Fix-Forward?** | **Always roll back** if a deploy occurred in the last 60 minutes, unless a schema migration makes rollback impossible. |
| **When NOT to use full ICS?** | Minor SEV-3/SEV-4 issues handled asynchronously in business hours via Jira/Slack without a war room. |

---

## 8. Hierarchical Budgets & Design Rules

| Slice | Rule | Control |
| :--- | :--- | :--- |
| **Command Authority** | Single IC owns all production changes during SEV-1. | No terminal command runs without verbal/written IC approval. |
| **Communication** | Single source of truth channel (`#inc-sev1-...`). | CL mirrors summaries to `#ops-incidents-broadcast` every 15m. |
| **Mitigation Bias** | Reversibility beats elegance during active burn. | Feature flags, `kubectl rollout undo`, and rate-limit shedding first. |
| **Shift Rotation** | No responder works $> 6$ hours continuously. | Automated PagerDuty handoff reminder at T+4h. |

---

## 9. Top Mitigations

1. **Automated Incident Bot:** `/incident declare` creates the Slack channel, Zoom bridge, Scribe doc, and pages IC/TL/CL in $< 10$ seconds.
2. **60-Minute Change Feed:** Pin a live feed of recent GitHub merges, ArgoCD syncs, and LaunchDarkly flag flips inside every incident channel.
3. **One-Click Rollback Runbooks:** Pre-tested `kubectl rollout undo` or ArgoCD rollback commands linked directly in every alert annotation.
4. **Kill-Switch Feature Flags:** Wrap expensive or non-essential paths (recommendations, analytics) in instant runtime circuit breakers.
5. **Executive Shielding:** Route all VP/PM inquiries to the CL's broadcast channel; kick non-responders out of the technical voice bridge if needed.
6. **15-Minute Timer Bot:** Scribe/bot pings the channel every 15 minutes prompting the CL for a status update and the IC for a progress check.

---

## 10. Production War Story: The 20-Person War Room Panic

```
INCIDENT SUMMARY: INC-4921
SEVERITY: P1 - Operational Disorganization
IMPACT: Outage lasted 3 hours 45 minutes; an uncoordinated manual database command corrupted 400 user records.
ROOT CAUSE: Lack of an Incident Commander resulted in two engineers executing contradictory recovery steps simultaneously.
```

### Incident Timeline

```mermaid
sequenceDiagram
    autonumber
    participant App as Core API
    participant Eng1 as Engineer Bob
    participant Eng2 as Engineer Carol
    participant Exec as VP of Sales
    participant DB as Postgres Cluster

    App->>App: Latency spikes to 10 seconds
    Note over Eng1,Eng2: 25 people jump into an unmoderated Zoom call with zero assigned roles.
    Exec->>Eng1: "Is this fixed in 5 minutes? We are losing customers!"
    Eng1->>DB: Runs manual SQL command to drop index without telling anyone
    Eng2->>App: Executes rolling pod restart simultaneously
    Note over DB: Index drop deadlocks with rolling restart connections · 400 carts corrupted.
    Note over Eng1,Eng2: Total chaos for 3.5 hours while engineers argue.
```

### The Post-Mortem & Fix

- **What Failed:** No Incident Commander was appointed. Nobody owned decision-making authority, no task delegation occurred, and engineers executed conflicting interventions in live production.
- **The Remediation:**
  1. Mandated that every SEV-1 incident must have an explicitly declared IC before any terminal command is run.
  2. Adopted standard Slack commands: `/incident declare`, `/incident role @bob IC`.
  3. Enforced strict protocol: **"All production changes during an active SEV-1 require explicit approval from the IC."**

---

## 11. Multi-Language Production Code: Incident Command State Machine

Use these production-ready state-machine implementations to enforce valid lifecycle transitions (`DECLARED -> TRIAGED -> MITIGATED -> RESOLVED -> POSTMORTEM`), role assignment, and status-update cadence tracking.

````carousel
```python
from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum
from typing import Dict, List, Optional


class Severity(str, Enum):
    SEV1 = "SEV-1"
    SEV2 = "SEV-2"
    SEV3 = "SEV-3"


class IncidentState(str, Enum):
    DECLARED = "DECLARED"
    TRIAGED = "TRIAGED"
    MITIGATED = "MITIGATED"
    RESOLVED = "RESOLVED"
    POSTMORTEM = "POSTMORTEM"


ALLOWED_TRANSITIONS = {
    IncidentState.DECLARED: {IncidentState.TRIAGED},
    IncidentState.TRIAGED: {IncidentState.MITIGATED},
    IncidentState.MITIGATED: {IncidentState.RESOLVED, IncidentState.TRIAGED},
    IncidentState.RESOLVED: {IncidentState.POSTMORTEM},
    IncidentState.POSTMORTEM: set(),
}


@dataclass
class Incident:
    incident_id: str
    title: str
    severity: Severity
    commander: str
    state: IncidentState = IncidentState.DECLARED
    roles: Dict[str, str] = field(default_factory=dict)
    timeline: List[str] = field(default_factory=list)
    mitigated_at: Optional[datetime] = None

    def assign_role(self, role: str, engineer: str) -> None:
        if role == "IC":
            self.commander = engineer
        self.roles[role] = engineer
        self._log(f"Role {role} assigned to {engineer}")

    def transition(self, target: IncidentState, actor: str) -> None:
        if target not in ALLOWED_TRANSITIONS[self.state]:
            raise ValueError(f"Invalid transition {self.state.value} -> {target.value}")
        if target == IncidentState.MITIGATED and "TL" not in self.roles:
            raise PermissionError("Cannot mark MITIGATED without an assigned Technical Lead")
        if target == IncidentState.MITIGATED:
            self.mitigated_at = datetime.now(timezone.utc)
        self.state = target
        self._log(f"State -> {target.value} by {actor}")

    def update_cadence_minutes(self) -> int:
        return {Severity.SEV1: 15, Severity.SEV2: 30, Severity.SEV3: 1440}[self.severity]

    def _log(self, msg: str) -> None:
        ts = datetime.now(timezone.utc).strftime("%H:%M:%SZ")
        self.timeline.append(f"[{ts}] {msg}")


if __name__ == "__main__":
    inc = Incident("INC-4921", "Checkout 504 Spike", Severity.SEV1, commander="alice")
    inc.assign_role("TL", "bob")
    inc.assign_role("CL", "carol")
    inc.transition(IncidentState.TRIAGED, "alice")
    inc.transition(IncidentState.MITIGATED, "alice")
    print(f"Cadence: {inc.update_cadence_minutes()}m | Timeline:", inc.timeline)
```

<!-- slide -->

```go
package main

import (
	"errors"
	"fmt"
	"time"
)

type IncidentState string

const (
	StateDeclared   IncidentState = "DECLARED"
	StateTriaged    IncidentState = "TRIAGED"
	StateMitigated  IncidentState = "MITIGATED"
	StateResolved   IncidentState = "RESOLVED"
	StatePostmortem IncidentState = "POSTMORTEM"
)

var validTransitions = map[IncidentState]map[IncidentState]bool{
	StateDeclared:   {StateTriaged: true},
	StateTriaged:    {StateMitigated: true},
	StateMitigated:  {StateResolved: true, StateTriaged: true},
	StateResolved:   {StatePostmortem: true},
	StatePostmortem: {},
}

type Incident struct {
	ID        string
	Severity  string
	Commander string
	TechLead  string
	State     IncidentState
	Timeline  []string
}

func (i *Incident) Transition(next IncidentState, actor string) error {
	if !validTransitions[i.State][next] {
		return fmt.Errorf("illegal state transition: %s -> %s", i.State, next)
	}
	if next == StateMitigated && i.TechLead == "" {
		return errors.New("technical lead must be assigned before mitigation")
	}
	i.State = next
	i.Timeline = append(i.Timeline, fmt.Sprintf("[%s] %s -> %s by %s",
		time.Now().UTC().Format(time.RFC3339), i.ID, next, actor))
	return nil
}

func main() {
	inc := &Incident{ID: "INC-4921", Severity: "SEV-1", Commander: "alice", TechLead: "bob", State: StateDeclared}
	_ = inc.Transition(StateTriaged, "alice")
	_ = inc.Transition(StateMitigated, "alice")
	fmt.Println("Current state:", inc.State, "Events:", len(inc.Timeline))
}
```

<!-- slide -->

```typescript
type Severity = 'SEV-1' | 'SEV-2' | 'SEV-3';
type IncidentState = 'DECLARED' | 'TRIAGED' | 'MITIGATED' | 'RESOLVED' | 'POSTMORTEM';

const TRANSITIONS: Record<IncidentState, IncidentState[]> = {
  DECLARED: ['TRIAGED'],
  TRIAGED: ['MITIGATED'],
  MITIGATED: ['RESOLVED', 'TRIAGED'],
  RESOLVED: ['POSTMORTEM'],
  POSTMORTEM: [],
};

export class IncidentCommand {
  public state: IncidentState = 'DECLARED';
  public roles: Partial<Record<'IC' | 'TL' | 'CL' | 'SCRIBE', string>> = {};
  public timeline: string[] = [];

  constructor(
    public readonly id: string,
    public readonly title: string,
    public readonly severity: Severity,
    icHandle: string
  ) {
    this.roles.IC = icHandle;
    this.log(`Declared ${severity} by IC ${icHandle}`);
  }

  assignRole(role: 'IC' | 'TL' | 'CL' | 'SCRIBE', handle: string): void {
    this.roles[role] = handle;
    this.log(`Assigned ${role} -> ${handle}`);
  }

  transition(next: IncidentState, actor: string): void {
    if (!TRANSITIONS[this.state].includes(next)) {
      throw new Error(`Invalid transition: ${this.state} -> ${next}`);
    }
    if (next === 'MITIGATED' && !this.roles.TL) {
      throw new Error('Assign a Technical Lead (TL) before mitigating.');
    }
    this.state = next;
    this.log(`Transitioned to ${next} by ${actor}`);
  }

  private log(entry: string): void {
    this.timeline.push(`[${new Date().toISOString()}] ${entry}`);
  }
}
```

<!-- slide -->

```csharp
using System;
using System.Collections.Generic;

public enum IncidentState { Declared, Triaged, Mitigated, Resolved, Postmortem }

public sealed class IncidentCommand
{
    private static readonly Dictionary<IncidentState, HashSet<IncidentState>> Allowed = new()
    {
        [IncidentState.Declared] = new() { IncidentState.Triaged },
        [IncidentState.Triaged] = new() { IncidentState.Mitigated },
        [IncidentState.Mitigated] = new() { IncidentState.Resolved, IncidentState.Triaged },
        [IncidentState.Resolved] = new() { IncidentState.Postmortem },
        [IncidentState.Postmortem] = new()
    };

    public string Id { get; }
    public IncidentState State { get; private set; } = IncidentState.Declared;
    public Dictionary<string, string> Roles { get; } = new();
    public List<string> Timeline { get; } = new();

    public IncidentCommand(string id, string ic)
    {
        Id = id;
        Roles["IC"] = ic;
        Timeline.Add($"[{DateTime.UtcNow:O}] Declared {id} by IC {ic}");
    }

    public void Transition(IncidentState next, string actor)
    {
        if (!Allowed[State].Contains(next))
            throw new InvalidOperationException($"Invalid transition {State} -> {next}");
        if (next == IncidentState.Mitigated && !Roles.ContainsKey("TL"))
            throw new InvalidOperationException("TL must be assigned before mitigation.");
        State = next;
        Timeline.Add($"[{DateTime.UtcNow:O}] {Id} -> {next} by {actor}");
    }
}
```
````

---

## 12. Hands-On CLI Workflows for Rapid Mitigation

When a SEV-1 occurs, memorizing fast, reversible mitigation commands saves precious error budget minutes.

```bash
# 1. Inspect recent Kubernetes deployment revisions (60-minute change rule)
kubectl rollout history deployment/checkout-service -n production

# 2. Immediately roll back to the previous known-good revision
kubectl rollout undo deployment/checkout-service -n production

# 3. Monitor rollback status in real time with a 60s timeout
kubectl rollout status deployment/checkout-service -n production --timeout=60s

# 4. Emergency horizontal scale-out during unexpected load spikes
kubectl scale deployment/checkout-service -n production --replicas=30

# 5. Check recent cluster events & OOMKills across the namespace
kubectl get events -n production --sort-by='.lastTimestamp' | tail -n 20

# 6. Verify 5xx error rate drops to baseline via Prometheus instant query
curl -s -G "http://localhost:9090/api/v1/query" \
  --data-urlencode 'query=sum(rate(http_requests_total{namespace="production",status=~"5.."}[2m])) / sum(rate(http_requests_total{namespace="production"}[2m]))'
```

---

## 13. Common Mistakes to Avoid

1. **The Typing IC:** The Incident Commander opens a terminal, loses situational awareness, and misses conflicting actions.
2. **Debugging in Production:** Spending 25 minutes attaching profilers or reading traces instead of rolling back a 10-minute-old deploy.
3. **Unmoderated Voice Calls:** Letting 25 engineers and 4 VPs talk over each other without a CL or designated speaker protocol.
4. **Silent Status Pages:** Waiting 45 minutes to update the Status Page while customers flood support queues.
5. **Fix-Forward Gambling:** Pushing a hurried "hotfix" PR during a SEV-1 instead of rolling back, often introducing a second outage.
6. **Premature Stand-Down:** Declaring "Resolved" the second error rate dips, before verifying 15 consecutive minutes of SLO stability.
7. **Hero Culture:** Letting one exhausted responder stay on the bridge for 10 hours without a scheduled 4-hour IC handoff.

---

## 14. Key Terms Glossary

| Key Term | Definition |
| :--- | :--- |
| **Incident Command System (ICS)** | Standardized command hierarchy (IC, TL, CL, Scribe) for coordinating emergency outage response. |
| **Incident Commander (IC)** | Single operational authority who coordinates responders, approves changes, and never types commands. |
| **Technical Lead (TL)** | Senior engineer directing technical triage, hypothesis testing, and mitigation execution. |
| **Communications Lead (CL)** | Responder owning internal stakeholder updates and external Status Page bulletins. |
| **Incident Scribe** | Role capturing the exact UTC timeline, metrics snapshots, and executed CLI commands. |
| **Mitigation** | Reversible action that restores user-facing SLOs without necessarily fixing root cause. |
| **MTTD / MTTA / MTTM / MTTR** | Mean Time to Detect, Acknowledge, Mitigate, and Resolve—the four segments of outage duration. |
| **Rule of Recent Changes** | Operational heuristic that 70–85% of outages stem from a change deployed within the last 60 minutes. |
| **Traffic Shedding** | Deliberately dropping or degrading non-critical requests to preserve core business paths. |
| **Warm Handoff** | Structured transfer of IC/TL roles at the 4–6 hour mark with full context summary. |

---

## 15. System Design Interview Questions & Answers

### Basic Conceptual Questions

<details>
<summary><strong>Q1: What is the First Law of Incident Management, and why does it matter? [BASIC]</strong></summary>

**Mitigate first, debug later.** During an active outage, every minute burns error budget and customer trust. Restoring service via a fast, reversible action (rollback, scale-out, circuit breaker) takes priority over understanding why the bug happened. Root-cause analysis belongs in the blameless post-mortem after service is healthy.
</details>

<details>
<summary><strong>Q2: Why must the Incident Commander never touch a keyboard during a SEV-1? [BASIC]</strong></summary>

The moment the IC starts debugging or typing commands, they experience tunnel vision: they stop tracking the incident clock, miss updates from other engineers, and fail to catch contradictory actions. If the IC has critical domain expertise needed for debugging, they must explicitly hand off the IC baton to another responder first.
</details>

<details>
<summary><strong>Q3: What are the four core ICS roles and their responsibilities? [BASIC]</strong></summary>

1. **Incident Commander (IC):** Holds operational authority, delegates tasks, approves production changes, manages the clock.
2. **Technical Lead (TL):** Directs technical investigation, assigns hypotheses, verifies mitigation safety.
3. **Communications Lead (CL):** Publishes regular updates (15m for SEV-1) to executives and the public Status Page.
4. **Scribe:** Documents the timeline, dashboard screenshots, and all commands executed.
</details>

<details>
<summary><strong>Q4: What criteria must be met before an incident is officially declared Resolved? [BASIC]</strong></summary>

1. Primary SLIs (error rate, latency) have remained within SLO thresholds for at least **15 consecutive minutes**.
2. Mitigation durability is confirmed (no secondary queue buildup or cache stampede).
3. All related Alertmanager alerts have transitioned to `resolved`.
4. A post-mortem owner is assigned and the retrospective is scheduled.
</details>

### Scenario-Based Architecture Questions

<details>
<summary><strong>Q5: An engineer suggests spending 20 minutes attaching a debugger during a live SEV-1. What does the IC say? [SCENARIO]</strong></summary>

*"Denied. Mitigate first, debug later. Our error budget is burning rapidly. Prepare an immediate rollback to the previous revision. Once service is restored for 15 minutes, you can reproduce and debug the faulty build in staging."*
</details>

<details>
<summary><strong>Q6: The VP of Sales joins the war room voice call and demands an ETA. How should this be handled? [SCENARIO]</strong></summary>

The **Communications Lead (CL)** immediately intercepts: *"Hi, I am the Communications Lead. The team is actively executing a mitigation. Please join `#ops-incidents-broadcast` where I post updates every 15 minutes so we can keep the technical bridge clear for responders."* Neither the IC nor the TL pauses to field executive questions.
</details>

<details>
<summary><strong>Q7: A deploy 10 minutes ago included a non-reversible database schema migration, and now errors are 12%. What do you do? [SCENARIO]</strong></summary>

Because a blind `kubectl rollout undo` might crash old app code against the new schema, the TL evaluates **compatibility**:
1. If the migration was additive (new nullable column), roll back the app immediately.
2. If destructive/incompatible, shed non-critical traffic, spin up a read-replica or restore point if data is affected, or execute a tested forward-compatibility patch under strict IC approval.
</details>

<details>
<summary><strong>Q8: Two simultaneous SEV-1 incidents fire in different services. How does ICS scale? [SCENARIO]</strong></summary>

ICS scales **horizontally**: each SEV-1 gets its own dedicated Slack channel, its own IC, and its own TL. An **Area/Executive Incident Commander** coordinates shared resources (e.g., if both incidents compete for the same DBA team) and freezes all non-emergency deployments across the organization.
</details>

### Advanced & Tricky Interview Questions

<details>
<summary><strong>Q9: How do you prevent "false-positive fatigue" when encouraging anyone to declare an incident? [TRICKY]</strong></summary>

Separate **declaration** from **severity**: anyone can declare a SEV-3 or "Investigation" channel with zero penalty. If triage reveals no customer impact, the IC closes it in 3 minutes as a "False Alarm / Near Miss" with a thank-you note. Punishing false positives causes engineers to hesitate for 20 minutes during real SEV-1s.
</details>

<details>
<summary><strong>Q10: Why can an immediate rollback still cause a secondary outage? [TRICKY]</strong></summary>

1. **Cold Caches / Stampede:** Restarting all pods simultaneously flushes in-memory caches and triggers a thundering herd on the database.
2. **Schema Skew:** Old code may fail if a migration dropped or renamed columns.
3. **Accumulated Queue Backlog:** A 20-minute queue backlog can overwhelm healthy pods the instant they come up unless rate limiting or gradual traffic shifting is applied.
</details>

<details>
<summary><strong>Q11: How do you measure whether your Incident Response process is actually improving over quarters? [TRICKY]</strong></summary>

Track **p95 MTTD**, **p95 MTTA**, and **p95 MTTM** separately (not just aggregate MTTR), alongside **Rollback Ratio**, **Post-Incident Survey Responder Stress Score**, and **% of SEV-1s with a named IC within 5 minutes**.
</details>

<details>
<summary><strong>Q12: During a 10-hour regional cloud outage, how do you prevent responder burnout? [TRICKY]</strong></summary>

Enforce mandatory **4-to-6-hour shift rotations** with a 15-minute **warm handoff** checklist (current state, ruled-out hypotheses, active mitigations, next checkpoint). The outgoing IC must log off completely and not lurk in Slack.
</details>

---

## 16. One-Page Master Cheat Sheet

```
+-----------------------------------------------------------------------------+
|                INCIDENT RESPONSE & ICS MASTER CHEAT SHEET                   |
+-----------------------------------------------------------------------------+
| GOLDEN RULE: Mitigate first, debug later. Restore SLOs before root-cause.   |
+-----------------------------------------------------------------------------+
| ICS ROLES:                                                                  |
|  * IC (Incident Commander) : Owns clock, approves changes, NEVER TYPES.     |
|  * TL (Technical Lead)     : Directs diagnostics & executes mitigations.    |
|  * CL (Comms Lead)         : Status Page + 15m exec updates; shields IC.    |
|  * Scribe                  : Logs UTC timeline, commands, screenshots.      |
+-----------------------------------------------------------------------------+
| 4-PHASE LIFECYCLE:                                                          |
|  1. Triage (<5m)  -> Assess blast radius, assign IC/TL/CL, open #inc-...    |
|  2. Mitigate      -> Check last 60m changes -> Rollback / Shed Traffic.     |
|  3. Resolve       -> 15m consecutive green SLIs -> Stand down war room.     |
|  4. Post-Mortem   -> Blameless 5 Whys + Preventative/Detective/Corrective.  |
+-----------------------------------------------------------------------------+
| MATH: MTTR = MTTD + MTTA + MTTM + MTTV  |  Availability = MTBF/(MTBF+MTTR)  |
+-----------------------------------------------------------------------------+
```

---

## Further Reading & Sources

- *Site Reliability Engineering* (Beyer et al., O'Reilly) — Chapter 14: Managing Incidents
- *Incident Management for Operations* (Rob Schnepp, Ron Vidal, Chris Hawley, O'Reilly)
- PagerDuty Incident Response Documentation — [response.pagerduty.com](https://response.pagerduty.com/)
- Google Cloud SRE Resources — [sre.google/sre-book/managing-incidents](https://sre.google/sre-book/managing-incidents/)

---

## Next

Continue to **[06-blameless-postmortems](../06-blameless-postmortems/README.md)** to transform painful outages into enduring organizational resilience through blameless post-mortem analysis.
