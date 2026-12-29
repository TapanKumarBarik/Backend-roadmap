# Blameless Post-Mortems and Incident Retrospectives

<!-- hero: hld -->
**Track 20: SRE Practices · Lesson 7 of 9** · Prerequisites: [05-incident-response-process](../05-incident-response-process/README.md)

> [!sixty]
> 1. **You cannot fire your way to reliability.** Punishing engineers for outages hides mistakes and slows MTTD; treat human error as a symptom of missing systemic guardrails.
> 2. **Use 5 Whys to drill past human triggers to structural fixes.** Never stop at "Bob ran DROP TABLE"—trace why production lacked least-privilege IAM, `--dry-run`, and an admin API.
> 3. **Ship three tiers of action items: Preventative, Detective, and Mitigative.** Make the bug impossible, detect it faster (MTTD), and recover faster (MTTM).
> 4. **Close the "Action Item Graveyard."** Leaving 4 P0/P1 action items overdue with a 5% monthly recurrence risk creates a `45.96%` probability of a repeat outage within 90 days.
> 5. **Anchor timelines to contemporaneous facts to defeat hindsight bias.** Document what responders could actually see at each UTC timestamp, including "Where We Got Lucky."

> [!TIP]
> **The Golden Rule of Blameless Post-Mortems:**
> **You cannot fire your way to reliability.** Punishing or shaming engineers who cause outages creates a culture of fear where employees hide mistakes, delay incident declarations, and resist taking ownership. Assume engineers always make reasonable decisions given the information, tools, and context they had at the time. If a system allows a single human typo to take down production, **the system is flawed, not the human.**

## Roadmap

An outage whose only outcome is "engineers will be more careful next time" is guaranteed to happen again. Blameless post-mortems turn painful incidents into permanent architectural, monitoring, and tooling upgrades.

After this lecture you will be able to:
- Conduct blameless 5 Whys root-cause analysis (including branching Swiss-Cheese trees) without hindsight bias.
- Categorize remediation work into Preventative, Detective, and Mitigative action items with named owners and SLAs.
- Quantify repeat-outage risk from overdue reliability debt (`P_repeat = 1 - (1 - p)^(3N)`).
- Run post-mortem governance (24–48h draft, <5d publish, 14d P0 SLA, 30d P1 SLA) so action items preempt feature work instead of rotting in wikis.

> [!key]
> Treat human error as the starting point of a blameless 5 Whys investigation, and never close a post-mortem until every Preventative, Detective, and Mitigative action item has a named owner, Jira ticket, and SLA.

<!-- play: learn-obs-budget-lab -->

---

## 1. What a Blameless Post-Mortem Is, and What It Isn't

A superficial post-mortem stops at the proximate human trigger: *"Bob ran the wrong command."* A blameless SRE post-mortem drills through human actions to uncover the structural, procedural, and tooling vulnerabilities that made the failure inevitable.

| Term | Precise Meaning | Example |
| :--- | :--- | :--- |
| **Blameless Post-Mortem** | Structured retrospective assuming good faith, analyzing systemic, tooling, and architectural gaps rather than individual fault. | Replacing "Bob dropped the table" with "Production DB allowed unguarded DDL without read-only defaults." |
| **Trigger (Proximate Event)** | Immediate catalyst that exposed a latent vulnerability. | Deploying `PR #1421` with `timeout: 50ms` instead of `5000ms`. |
| **Root Cause (Systemic)** | Underlying architectural or process defect that allowed the trigger to cause an outage. | Config unmarshaler lacked schema bounds validation; CI lacked canary error-rate gates. |
| **5 Whys Excavation** | Iterative causal questioning (usually 5+ hops) moving from symptom to systemic engineering fix. | Asking "Why?" until reaching missing IAM least-privilege and missing admin UI. |
| **Near Miss** | An incident caught just before customer impact (or impacting $< 0.1\%$ of budget) that still merits a post-mortem. | Staging DB wiped by migration script; prevented from hitting prod only by luck. |

### Why It Matters

1. **Psychological Safety Accelerates MTTD:** Engineers who know they will not be punished report anomalies immediately instead of quietly trying to "fix it before anyone notices."
2. **Converts Outages into Permanent Hardening:** Every P0/P1 action item eliminates an entire *class* of failures rather than lecturing one person to "be more careful."
3. **Preserves Institutional Memory:** Published, searchable post-mortems prevent new hires from repeating the exact same mistake 18 months later.

---

## 2. Anatomy: 5 Whys & Three Tiers of Action Items

### The 5 Whys Root-Cause Excavation

**5 Whys (Steps 1–3): Symptom to Process Gap**

```mermaid
flowchart TD
    Why1["1. Why did DB drop?\nEngineer ran DROP TABLE orders on prod"]
    Why2["2. Why in prod?\nManually fixing a corrupted customer row"]
    Why3["3. Why manual SQL?\nSupport portal lacked a row-edit API"]

    Why1 --> Why2 --> Why3
```

**5 Whys (Steps 4–5) & Systemic Fixes**

```mermaid
flowchart TD
    Why4["4. Why did terminal allow DROP?\nCLI lacked confirmation & guardrails"]
    Why5["5. Why did user have DROP perms?\nTeam shared a root superuser password"]
    Fix["Systemic Fixes:\nLeast-Privilege IAM, Admin Portal, Read-Only CLI"]

    Why4 --> Why5 --> Fix
```

### Three Tiers of Incident Action Items

```mermaid
flowchart TD
    Prev["1. Preventative\nMake failure impossible (schema checks, IAM)"]
    Det["2. Detective\nNotice faster (burn-rate alerts, canaries)"]
    Corr["3. Mitigative\nRecover faster (auto-rollbacks, circuit breakers)"]

    Prev --> Det --> Corr
```

| Action Item Type | Purpose | Production Example |
| :--- | :--- | :--- |
| **Preventative** | Prevents this class of bug from ever reaching production again. | Add pre-commit JSON schema validation and CI linter to block malformed configuration files before merging. |
| **Detective** | Reduces Mean Time to Detect ($\text{MTTD}$). | Write a Prometheus alerting rule that triggers if queue depth increases monotonically for $> 3$ minutes. |
| **Mitigative** | Reduces Mean Time to Mitigate ($\text{MTTM}$). | Implement an automated rollback trigger in ArgoCD if canary error rate exceeds $1\%$ during deployment. |

> [!WARNING]
> **The #1 Trap: "Action Item Graveyard" Docs.**
> Writing brilliant post-mortems in Google Docs or Confluence that sit unread while P0 action items languish in the backlog guarantees you will suffer the exact same outage within 90 days. **Rule:** A post-mortem is NOT closed until every P0/P1 action item has an individual owner, a Jira ticket, and a scheduled sprint due date.

> [!model]
> Think of a **blameless post-mortem as aviation NTSB crash investigation**: investigators assume pilots acted reasonably with their instruments, trace the Swiss-Cheese alignment of missing safeguards, and mandate engineering fixes across the entire fleet.

> [!pitfall]
> **Stopping the 5 Whys at a single linear blame-like cause or writing timelines with hindsight bias.** Complex outages involve multiple failed defenses (bad config + broken canary + noisy alerts); anchor every timeline entry to what responders could see at that exact UTC minute.

---

## 3. Mathematical Model: Recurrence Risk & Action-Item SLA Velocity

Post-mortem effectiveness can be measured quantitatively via **Action Item Closure Rate** and **Recurrence Probability**.

### Systemic Debt & Recurrence Equations

Let $N_{\text{open}}$ be the number of overdue P0/P1 post-mortem action items, and $p_i$ be the monthly probability that trigger $i$ recurs. Assuming independent latent defects, the probability $P_{\text{repeat}}$ of suffering at least one repeat outage in a quarter ($3$ months) is:

$$P_{\text{repeat}} = 1 - \prod_{i=1}^{N_{\text{open}}} (1 - p_i)^3$$

The **Post-Mortem SLA Compliance Rate** ($R_{\text{SLA}}$) and **Action-Item Closure Velocity** ($V_{\text{close}}$) are:

$$R_{\text{SLA}} = \frac{\text{P0/P1 Items Closed Within SLA}}{\text{Total P0/P1 Items Created}} \times 100\%$$

$$\text{Net Reliability Debt} = \text{Items Opened/Month} - \text{Items Closed/Month}$$

### Worked Numerical Example

Suppose a platform team has **$4$ overdue P0/P1 action items** from recent outages, each with a **$5\%$ monthly chance** ($p_i = 0.05$) of its trigger recurring:

$$P_{\text{repeat}} = 1 - (1 - 0.05)^{4 \times 3} = 1 - (0.95)^{12} = 1 - 0.5404 = 45.96\%$$

Nearly a **50% chance of a repeat outage within 90 days** simply from leaving 4 action items unshipped! Closing 3 of those 4 items drops $P_{\text{repeat}}$ to $1 - 0.95^3 = 14.26\%$.

---

## 4. Metrics & Percentiles

| Metric | Meaning | Alert / Escalation When |
| :--- | :--- | :--- |
| **Post-Mortem Completion SLA** | % of SEV-1/SEV-2 incidents with published PM within 5 business days. | $< 95\%$ (escalate to Engineering VP). |
| **P0 Action Item Closure SLA** | % of P0 preventative items closed within 14 days. | $< 100\%$ (freeze feature work for owning team). |
| **P1 Action Item Closure SLA** | % of P1 items closed within 30 days. | $< 90\%$ (review in monthly reliability sync). |
| **Repeat Incident Rate** | % of SEV-1/SEV-2 incidents sharing root cause with a prior PM. | $> 5\%$ (indicates superficial 5 Whys or ignored tickets). |
| **Action-Item Aging (p90)** | 90th percentile age of open P0/P1 remediation tickets. | $> 30\text{ days}$. |

### Worked Example: Sprint Capacity Allocation

If a 6-engineer team generates **3 P0/P1 action items** per month averaging **2 engineer-days each** ($6\text{ engineer-days/month}$ out of $120$ total engineer-days), dedicating just **5% of sprint capacity** keeps $\text{Net Reliability Debt} \le 0$.

---

## 5. Compounding & Failure Modes

1. **Blame-Driven Concealment:** Firing or reprimanding an engineer drives error reporting underground; minor staging warnings go unmentioned until a catastrophic SEV-1 occurs.
2. **Proximate-Cause Fallacy:** Stopping 5 Whys at *"Human error — remind team to double-check"* guarantees recurrence under fatigue or on-call stress.
3. **Orphaned Tickets:** Assigning action items to `"@platform-team"` instead of a named individual guarantees nobody picks them up.
4. **Hindsight Bias:** Judging responders by outcomes (*"Why didn't you see that metric?"*) instead of reconstructing what dashboards and alerts actually showed at T+2m.

---

## 6. Numbers Every Engineer Must Know

| Item | Typical | Implication |
| :--- | :--- | :--- |
| **Draft Timeline Window** | $24 - 48\text{ hours}$ | Reconstruct UTC timeline while Slack logs and Grafana panels are fresh. |
| **PM Review Meeting** | $45 - 60\text{ minutes}$ | Collaborative, blameless walkthrough; never a trial or interrogation. |
| **P0 Action Item SLA** | $7 - 14\text{ days}$ | Takes automatic precedence over sprint feature work. |
| **P1 Action Item SLA** | $30\text{ days}$ | Tracked weekly until verified in production. |
| **5 Whys Depth** | $5 - 7\text{ levels}$ | Stop only when you reach a systemic, testable engineering or process fix. |
| **Action Items per PM** | $3 - 6\text{ items}$ | Too many ($>10$) dilutes focus and leads to zero completion. |

---

## 7. Protocol Deep Dive: Blameless Review Lifecycle

**Review Lifecycle (Part 1: Draft to Tickets)**

```mermaid
stateDiagram-v2
    [*] --> DraftTimeline: Incident Resolved
    DraftTimeline --> FiveWhysAnalysis: Logs Archived (24h)
    FiveWhysAnalysis --> TicketCreation: P0/P1 Items Assigned
```

**Review Lifecycle (Part 2: Review to Closure)**

```mermaid
stateDiagram-v2
    TicketCreation --> BlamelessReview: Walkthrough (48-72h)
    BlamelessReview --> Published: Company Readout
    Published --> Closed: P0/P1 Tickets Done
```

### Decision Matrix

| Question | Answer |
| :--- | :--- |
| **Which incidents require a full PM?** | All SEV-1s, all SEV-2s, any data-loss event, and any high-risk **Near Miss**. |
| **Who writes the post-mortem?** | Usually the **Technical Lead** or **Incident Commander**, with timeline data from the **Scribe**. |
| **Should executives attend?** | Yes, as learners supporting systemic fixes—never to assign blame or demand punishments. |
| **When NOT to hold a formal PM?** | Routine SEV-3 bugs with zero SLO impact and obvious unit-test fixes. |

---

## 8. Hierarchical Budgets & Design Rules

| Slice | Rule | Control |
| :--- | :--- | :--- |
| **Language & Tone** | Zero accusatory pronouns or disciplinary framing. | Peer review check for hindsight bias before publishing. |
| **Ownership** | Every ticket has 1 named individual owner + due date. | Jira automation rejects PM tickets missing `Assignee` or `DueDate`. |
| **Priority Enforcement** | P0/P1 PM tickets preempt feature roadmap items. | Error Budget Policy pauses feature merges if P0 SLA is breached. |
| **Knowledge Sharing** | All PMs published to internal searchable repository. | Monthly "Wheel of Misfortune" tabletop drill using past PMs. |

---

## 9. Top Mitigations

1. **Automated Scribe Export:** Bot exports pinned Slack messages, Grafana snapshot URLs, and timestamps into the PM template at incident close.
2. **Pre-Flight Blameless Checklist:** Require every PM to list *"What Went Well"*, *"What Went Poorly"*, and *"Where We Got Lucky"* to highlight hidden fragility.
3. **Tiered Defense Mapping:** Require at least one **Preventative** and one **Detective** action item per SEV-1 PM.
4. **SLA Escalation Bot:** Weekly Slack digest listing overdue P0/P1 post-mortem tickets and their owners.
5. **Wheel of Misfortune Drills:** Re-enact real past post-mortems in team meetings so new engineers practice debugging under realistic scenarios.
6. **Guardrail Automation:** Convert manual runbook steps discovered in 5 Whys into CI checks, IAM policies, or Kubernetes admission webhooks.

---

## 10. Production War Story: The Finger-Pointing Disaster

```
INCIDENT SUMMARY: INC-1092
SEVERITY: P1 - Cultural & Operational Catastrophe
IMPACT: The same database outage recurred 3 months later; 2 senior engineers resigned; catastrophic customer data loss.
ROOT CAUSE: Management fired a junior engineer for running a faulty migration instead of fixing the dangerous deployment pipeline.
```

### Incident Timeline

**Phase 1: Blame & Fear Silences Reporting**

```mermaid
sequenceDiagram
    autonumber
    participant Dev as Junior Eng Dave
    participant DB as Prod DB Cluster
    participant Exec as VP of Eng

    Dev->>DB: Run raw migration via psql in prod
    Note over DB: Locks accounts table -> 2h outage
    Exec->>Dev: "You violated protocol! You are fired."
    Note over Exec: No post-mortem; team hides errors for 3mo
```

**Phase 2: Repeat Outage & Attrition**

```mermaid
sequenceDiagram
    autonumber
    participant Dev2 as Senior Eng Elena
    participant DB as Prod DB Cluster
    participant Exec as VP of Eng

    Dev2->>DB: 3 months later, runs similar script
    Note over DB: Identical table lock -> 3h outage
    Dev2->>Exec: Resigns: "This workplace is unsafe."
```

### The Post-Mortem & Transformation

- **The Fallacy:** Leadership believed punishing the individual would deter future mistakes.
- **The Reality:** Firing Dave did nothing to fix the vulnerable database script runner. It created paranoia, hid emerging bugs, and caused the exact same outage 90 days later.
- **The SRE Transformation:**
  1. Guaranteed a 100% blameless post-mortem policy.
  2. Banned all direct production database terminal access.
  3. Replaced manual scripts with declarative, version-controlled migration tools (`golang-migrate` / `Flyway`) gated by automated CI/CD canaries.

---

## 11. The Standard SRE Post-Mortem Document Template

```markdown
# Incident Post-Mortem: [INC-8491] Payment Gateway Timeout Outage

| Metadata | Details |
| :--- | :--- |
| **Date** | 2026-11-10 |
| **Authors** | @alice (Tech Lead), @bob (Incident Commander) |
| **Status** | Completed / Action Items In Progress |
| **Severity** | SEV-1 (Critical) |
| **Impact** | 12,400 checkout attempts failed (18% of global traffic) |
| **Duration** | 42 minutes (14:15 UTC - 14:57 UTC) |

## 1. Executive Summary
On 2026-11-10 at 14:15 UTC, our primary payment gateway began returning HTTP 504 Gateway Timeouts.
The incident was triggered by a configuration deployment that misconfigured the connection timeout
to our upstream payment provider. Service was restored at 14:57 UTC via Kubernetes rollback to rev 82.

## 2. Impact & SLO Assessment
- **Availability SLI:** Dropped from 99.98% to 98.12% during the 42-minute window.
- **Error Budget Impact:** Consumed 14.2% of our rolling 30-day error budget.

## 3. Incident Timeline (All times UTC)
- **14:10** - PR #1421 merged (Updated payment client timeout configurations).
- **14:14** - Deployment completed to production pods.
- **14:15** - Alert fires: `ErrorBudgetBurnRateFast` (14.4x burn rate detected).
- **14:17** - @bob acknowledges page, declares SEV-1, establishes Incident Command.
- **14:22** - @alice inspects Tempo traces; identifies client timeout set to 50ms instead of 5000ms.
- **14:25** - IC approves immediate rollback.
- **14:28** - `kubectl rollout undo deployment/payment-api` executed.
- **14:35** - Error rate drops back to baseline (0.01%).
- **14:50** - 15 minutes of stability verified; IC declares incident RESOLVED.

## 4. What Went Well / What Went Poorly / Where We Got Lucky
- **What Went Well:** Burn-rate alert paged within 60s; Tempo traces pinpointed timeout immediately.
- **What Went Poorly:** Config change lacked CI schema validation; staging lacked real latency simulation.
- **Where We Got Lucky:** Occurred mid-day Tuesday when all senior SREs were online.

## 5. 5 Whys Root-Cause Analysis
1. *Why did checkout fail?* Payment service timed out waiting for upstream bank responses.
2. *Why did it time out?* Client timeout was set to 50ms, but banks require up to 800ms.
3. *Why was it 50ms?* Developer intended `5000ms`, omitted two zeros in `config.yaml`.
4. *Why was the typo not caught?* Config parser did not enforce minimum threshold bounds.
5. *Why no bounds checking?* Config library used raw unmarshaling without struct validation tags.

## 6. Action Items & Remediation Tickets

| Action Item | Type | Owner | Ticket ID | Priority |
| :--- | :--- | :--- | :--- | :--- |
| Add validator tags ensuring `timeout >= 1000ms` | Preventative | @alice | JIRA-4011 | P0 |
| Deploy automated canary rollback if error rate > 1% | Mitigative | @bob | JIRA-4012 | P1 |
| Add synthetic payment probe to staging pipeline | Detective | @carol | JIRA-4013 | P2 |
```

---

## 12. Multi-Language Production Code: Action-Item SLA & Recurrence Tracker

Use these implementations to enforce post-mortem action-item SLAs (P0 = 14d, P1 = 30d), block premature PM closure, and compute quarterly repeat-outage risk.

````carousel
```python
from dataclasses import dataclass
from datetime import date, timedelta
from enum import Enum
from typing import List


class Priority(str, Enum):
    P0 = "P0"
    P1 = "P1"
    P2 = "P2"


class DefenseTier(str, Enum):
    PREVENTATIVE = "PREVENTATIVE"
    DETECTIVE = "DETECTIVE"
    MITIGATIVE = "MITIGATIVE"


SLA_DAYS = {Priority.P0: 14, Priority.P1: 30, Priority.P2: 90}


@dataclass
class ActionItem:
    ticket_id: str
    title: str
    priority: Priority
    tier: DefenseTier
    owner: str
    created_on: date
    closed: bool = False

    def due_date(self) -> date:
        return self.created_on + timedelta(days=SLA_DAYS[self.priority])

    def is_overdue(self, today: date) -> bool:
        return not self.closed and today > self.due_date()


def evaluate_postmortem_health(items: List[ActionItem], today: date) -> dict:
    if not any(i.tier == DefenseTier.PREVENTATIVE for i in items):
        raise ValueError("Post-mortem must include at least one PREVENTATIVE action item.")
    overdue = [i.ticket_id for i in items if i.is_overdue(today)]
    open_critical = sum(1 for i in items if not i.closed and i.priority in (Priority.P0, Priority.P1))
    # Assume 5% monthly recurrence risk per open critical defect over 3 months
    repeat_risk_90d = 1.0 - (0.95 ** (open_critical * 3))
    return {
        "overdue_tickets": overdue,
        "open_p0_p1": open_critical,
        "quarterly_repeat_risk_pct": round(repeat_risk_90d * 100, 2),
        "feature_freeze_recommended": any(i.priority == Priority.P0 and i.is_overdue(today) for i in items),
    }


if __name__ == "__main__":
    created = date(2026, 11, 1)
    sample = [
        ActionItem("JIRA-4011", "Add timeout bounds", Priority.P0, DefenseTier.PREVENTATIVE, "alice", created, False),
        ActionItem("JIRA-4012", "Auto canary rollback", Priority.P1, DefenseTier.MITIGATIVE, "bob", created, True),
    ]
    print(evaluate_postmortem_health(sample, date(2026, 11, 20)))
```

<!-- slide -->

```go
package main

import (
	"fmt"
	"math"
	"time"
)

type Priority string

const (
	P0 Priority = "P0"
	P1 Priority = "P1"
	P2 Priority = "P2"
)

type ActionItem struct {
	TicketID  string
	Priority  Priority
	Tier      string
	Owner     string
	CreatedAt time.Time
	Closed    bool
}

func (a ActionItem) IsOverdue(now time.Time) bool {
	if a.Closed {
		return false
	}
	sla := map[Priority]int{P0: 14, P1: 30, P2: 90}[a.Priority]
	return now.After(a.CreatedAt.AddDate(0, 0, sla))
}

func QuarterlyRepeatRisk(openCritical int) float64 {
	return (1.0 - math.Pow(0.95, float64(openCritical*3))) * 100.0
}

func main() {
	created := time.Now().AddDate(0, 0, -20)
	items := []ActionItem{
		{TicketID: "JIRA-4011", Priority: P0, Tier: "PREVENTATIVE", Owner: "alice", CreatedAt: created, Closed: false},
		{TicketID: "JIRA-4012", Priority: P1, Tier: "MITIGATIVE", Owner: "bob", CreatedAt: created, Closed: true},
	}
	openCrit := 0
	for _, item := range items {
		if !item.Closed && (item.Priority == P0 || item.Priority == P1) {
			openCrit++
		}
		fmt.Printf("%s overdue=%v\n", item.TicketID, item.IsOverdue(time.Now()))
	}
	fmt.Printf("90-day repeat risk: %.2f%%\n", QuarterlyRepeatRisk(openCrit))
}
```

<!-- slide -->

```typescript
type Priority = 'P0' | 'P1' | 'P2';
type DefenseTier = 'PREVENTATIVE' | 'DETECTIVE' | 'MITIGATIVE';

interface ActionItem {
  ticketId: string;
  priority: Priority;
  tier: DefenseTier;
  owner: string;
  createdAt: Date;
  closed: boolean;
}

const SLA_DAYS: Record<Priority, number> = { P0: 14, P1: 30, P2: 90 };

export function auditPostmortem(items: ActionItem[], now: Date = new Date()) {
  const hasPreventative = items.some((i) => i.tier === 'PREVENTATIVE');
  if (!hasPreventative) {
    throw new Error('At least one PREVENTATIVE action item is mandatory.');
  }

  const overdue = items.filter((i) => {
    if (i.closed) return false;
    const due = new Date(i.createdAt.getTime() + SLA_DAYS[i.priority] * 86_400_000);
    return now > due;
  });

  const openCritical = items.filter((i) => !i.closed && (i.priority === 'P0' || i.priority === 'P1')).length;
  const repeatRiskPct = Number(((1 - Math.pow(0.95, openCritical * 3)) * 100).toFixed(2));

  return {
    overdueIds: overdue.map((i) => i.ticketId),
    openCritical,
    repeatRiskPct,
  };
}
```

<!-- slide -->

```csharp
using System;
using System.Collections.Generic;
using System.Linq;

public enum Priority { P0, P1, P2 }
public enum DefenseTier { Preventative, Detective, Mitigative }

public record ActionItem(string TicketId, Priority Priority, DefenseTier Tier, string Owner, DateTime CreatedUtc, bool Closed);

public static class PostmortemAuditor
{
    private static readonly Dictionary<Priority, int> SlaDays = new()
    {
        [Priority.P0] = 14, [Priority.P1] = 30, [Priority.P2] = 90
    };

    public static double QuarterlyRepeatRiskPct(IEnumerable<ActionItem> items)
    {
        int openCrit = items.Count(i => !i.Closed && (i.Priority == Priority.P0 || i.Priority == Priority.P1));
        return Math.Round((1.0 - Math.Pow(0.95, openCrit * 3)) * 100.0, 2);
    }

    public static IReadOnlyList<string> OverdueTickets(IEnumerable<ActionItem> items, DateTime nowUtc) =>
        items.Where(i => !i.Closed && nowUtc > i.CreatedUtc.AddDays(SlaDays[i.Priority]))
             .Select(i => i.TicketId)
             .ToList();
}
```
````

---

## 13. Hands-On CLI Workflows: Timeline Reconstruction

Reconstruct an exact UTC incident timeline from Kubernetes events, deployment history, and Loki/Prometheus logs:

```bash
# 1. Inspect exact deployment rollout timestamps in production
kubectl rollout history deployment/payment-api -n production --revision=82

# 2. Export recent cluster events with ISO timestamps for the Scribe timeline
kubectl get events -n production -o custom-columns=LASTSEEN:.lastTimestamp,TYPE:.type,REASON:.reason,MSG:.message --sort-by='.lastTimestamp'

# 3. Query Prometheus range data for the 1-hour incident window (step=60s)
curl -s -G "http://localhost:9090/api/v1/query_range" \
  --data-urlencode 'query=sum(rate(http_requests_total{status=~"5.."}[1m])) / sum(rate(http_requests_total[1m]))' \
  --data-urlencode 'start=2026-11-10T14:00:00Z' \
  --data-urlencode 'end=2026-11-10T15:00:00Z' \
  --data-urlencode 'step=60s' | jq '.data.result[0].values[:5]'
```

---

## 14. Common Mistakes to Avoid

1. **Naming & Shaming:** Writing *"Bob forgot to check staging"* instead of *"Deployment pipeline lacked automated staging smoke tests."*
2. **Stopping at Why #1:** Concluding *"human error"* without excavating the missing guardrails, permissions, or UI gaps.
3. **Unowned Action Items:** Leaving tickets assigned to a whole team or without a Jira ID.
4. **Missing Preventative Controls:** Listing only detective alerts (*"add another dashboard"*) without fixing the underlying defect.
5. **Skipping Near-Miss Post-Mortems:** Ignoring close calls wastes free learning opportunities before customer impact occurs.
6. **Publishing Without Sharing:** Burying post-mortems in private folders instead of sharing them across engineering.
7. **Letting P0 Tickets Rot:** Allowing feature sprints to repeatedly push P0 reliability fixes into future quarters.

---

## 15. Key Terms Glossary

| Key Term | Definition |
| :--- | :--- |
| **Blameless Post-Mortem** | Cultural and analytical practice assuming engineers acted in good faith, focusing on systemic fixes. |
| **5 Whys** | Iterative root-cause technique moving from proximate symptom to architectural/process defect. |
| **Proximate Trigger** | Immediate event that exposed a vulnerability (e.g., bad config deploy, traffic spike). |
| **Systemic Root Cause** | Latent design or tooling flaw that allowed the trigger to cause an outage. |
| **Preventative Action Item** | Engineering change making a failure class structurally impossible. |
| **Detective Action Item** | Monitoring or synthetic check that reduces MTTD if the failure recurs. |
| **Mitigative Action Item** | Automation (rollback, circuit breaker) that reduces MTTM during an outage. |
| **Hindsight Bias** | Fallacy of judging past responder decisions using knowledge only available after the outage. |
| **Near Miss** | High-risk failure caught before major customer impact, still deserving a post-mortem. |
| **Wheel of Misfortune** | Tabletop SRE exercise re-enacting historical post-mortems to train responders. |

---

## 16. System Design Interview Questions & Answers

### Basic Conceptual Questions

<details>
<summary><strong>Q1: What is the core philosophy behind a blameless post-mortem? [BASIC]</strong></summary>

Humans are fallible; systems must be resilient to human error. Punishing engineers creates fear, hides mistakes, and delays incident reporting. Assuming good faith lets teams uncover and fix the real architectural, tooling, and process flaws.
</details>

<details>
<summary><strong>Q2: Explain the difference between a Trigger and a Root Cause. [BASIC]</strong></summary>

- **Trigger:** The immediate catalyst (e.g., deploying a typo in `config.yaml`, a sudden traffic surge).
- **Root Cause:** The latent systemic defect (e.g., lack of schema validation in CI, missing rate limiter). Eliminating the trigger does nothing; eliminating the root cause permanently hardens the system.
</details>

<details>
<summary><strong>Q3: What are the three tiers of post-mortem action items? [BASIC]</strong></summary>

1. **Preventative:** Stops the bug from reaching production (schema validation, IAM least privilege).
2. **Detective:** Alerts faster if it happens (burn-rate alerts, synthetic probes).
3. **Mitigative:** Restores service faster (auto-rollback, circuit breakers).
</details>

<details>
<summary><strong>Q4: Why should "Where We Got Lucky" be included in every post-mortem? [BASIC]</strong></summary>

It exposes hidden fragility that did not fail *only* by coincidence (e.g., *"The outage happened at 2 PM when senior DBAs were online"*), prompting proactive fixes before the same bug hits at 3 AM.
</details>

### Scenario-Based Architecture Questions

<details>
<summary><strong>Q5: An executive asks in a post-mortem review, "Whose fault was this, and what disciplinary action was taken?" How do you respond? [SCENARIO]</strong></summary>

*"Per our blameless post-mortem policy, we do not attribute outages to individuals. Our engineers acted in good faith with the tools available. The failure was systemic: CI lacked config bounds validation and deployments lacked canary rollbacks. Disciplinary action won't prevent the next typo; shipping JIRA-4011 and JIRA-4012 makes this error class impossible."*
</details>

<details>
<summary><strong>Q6: What is the #1 reason post-mortem action items never get implemented, and how do you prevent it? [SCENARIO]</strong></summary>

Action items stay trapped in a wiki doc without owners or sprint priority. Prevent it by: (1) requiring a Jira ticket and named owner before closing the PM, and (2) enforcing an SRE policy where **P0/P1 action items preempt feature work** in the next sprint.
</details>

<details>
<summary><strong>Q7: A senior engineer intentionally bypassed a safety check in production and caused an outage. Is this still blameless? [SCENARIO]</strong></summary>

Yes—ask *why* they felt compelled to bypass the check. Almost always, the safety check was too slow, broken, or blocked an urgent customer fix. Fix the broken workflow rather than shaming the engineer (unless there was malicious sabotage).
</details>

<details>
<summary><strong>Q8: How do you handle a post-mortem when a third-party cloud provider (e.g., AWS us-east-1) caused the outage? [SCENARIO]</strong></summary>

You cannot fix AWS, so focus 5 Whys on **your own resilience**: *Why did a single-region AWS outage take down our users?* Action items become multi-AZ/multi-region failover, circuit-breaking third-party SDKs, and graceful degradation.
</details>

### Advanced & Tricky Interview Questions

<details>
<summary><strong>Q9: Why can "5 Whys" sometimes lead to a misleading single root cause? [TRICKY]</strong></summary>

Complex distributed systems fail from **multiple contributing factors** (Swiss Cheese Model), not one linear chain. Good SREs branch the 5 Whys tree when multiple independent defenses failed simultaneously (e.g., bad config + broken canary + alert fatigue).
</details>

<details>
<summary><strong>Q10: How do you combat hindsight bias when writing an incident timeline? [TRICKY]</strong></summary>

Anchor every timeline entry strictly to **what responders could observe at that exact timestamp** (logs, alerts, Slack messages), never what we learned 2 hours later. Ask *"What made that decision seem reasonable at 14:20 UTC?"*
</details>

<details>
<summary><strong>Q11: If a team has 25 open P1 action items from past post-mortems, what is your architectural diagnosis? [TRICKY]</strong></summary>

The team has **zero error budget governance**—leadership is prioritizing feature velocity over reliability debt. Invoke the Error Budget Policy: pause non-reliability feature launches until P0/P1 backlog drops below SLA thresholds.
</details>

<details>
<summary><strong>Q12: How do you measure the ROI of blameless post-mortems to a CFO? [TRICKY]</strong></summary>

Track **Repeat Incident Rate** (target $< 5\%$), **MTTD/MTTM reduction** over quarters, and **Error Budget preservation** (fewer feature freezes and fewer SLA customer credits paid out).
</details>

---

> [!cheatsheet] Blameless Post-Mortems — Master Cheat Sheet
> ### 1. 5 Whys & Action-Item Tiers
> - **5 Whys:** `Symptom -> Trigger -> Missing Guardrail -> Tooling/IAM Gap -> Systemic Fix`
> - **Preventative:** Make the failure impossible (CI schema checks, least-privilege IAM, `--dry-run`)
> - **Detective:** Cut MTTD (burn-rate alerts, synthetic probes)
> - **Mitigative:** Cut MTTM (automated canary rollbacks, circuit breakers)
>
> ### 2. Governance & Recurrence Math
> - `Draft`: `24–48h` | `Publish`: `< 5 business days` | `P0 SLA`: `14d` | `P1 SLA`: `30d`
> - `P_repeat = 1 - Product(1 - p_i)^3` (quarterly recurrence risk from overdue items)
> - `Repeat Incident Rate <= 5%`
>
> ### 3. Post-Mortem Closure Checklist
> - [ ] Timeline anchored to contemporaneous UTC logs/alerts (zero hindsight bias)
> - [ ] "Where We Got Lucky" documented to surface hidden fragility
> - [ ] Every P0/P1 action item has 1 named owner, Jira ID, and sprint due date
> - [ ] P0/P1 items scheduled to preempt feature work in the next sprint

---

## Interview questions

> [!interview]
> **An executive asks in a post-mortem review, "Whose fault was this, and what disciplinary action was taken?" How do you respond?**  
> Explain that blameless post-mortems assume engineers acted in good faith with the tools available, and disciplinary action cannot prevent the next typo. Point to the systemic fixes (CI schema validation, canary rollbacks, least-privilege IAM) that make that entire class of outage impossible.

> [!interview]
> **What is the #1 reason post-mortem action items never get implemented, and how do you prevent it?**  
> Action items stay trapped in wiki docs without owners or sprint priority. Prevent it by refusing to close any post-mortem until every P0/P1 item has a Jira ticket and named owner, and enforcing a policy where P0/P1 items preempt feature work in the next sprint.

> [!interview]
> **How do you handle a post-mortem when a third-party cloud outage (e.g., AWS `us-east-1`) caused your downtime?**  
> Since you cannot fix AWS, focus the 5 Whys on your own resilience: why did a single-region cloud outage take down your users? Action items become multi-AZ/multi-region failover, circuit-breaking third-party SDKs, and graceful degradation.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Blameless Post-Mortems Quiz](/practice/quiz/learn-sre-06-blameless-postmortems/).

<details>
<summary><strong>1. What is the difference between a Proximate Trigger and a Systemic Root Cause?</strong></summary>

The trigger is the immediate catalyst (e.g., deploying a bad timeout config), while the systemic root cause is the missing guardrail (e.g., lack of schema validation and canary rollback) that allowed the trigger to cause an outage.
</details>

<details>
<summary><strong>2. What are the three tiers of post-mortem action items?</strong></summary>

Preventative (make failure impossible), Detective (cut MTTD), and Mitigative (cut MTTM).
</details>

<details>
<summary><strong>3. Why should "Where We Got Lucky" be included in every post-mortem?</strong></summary>

It exposes hidden fragility that avoided catastrophe only by coincidence (e.g., occurring at 2 PM instead of 3 AM) so teams fix it proactively.
</details>

<details>
<summary><strong>4. What is the standard closure SLA for P0 and P1 post-mortem action items?</strong></summary>

14 days for P0 preventative items (100% SLA) and 30 days for P1 items.
</details>

<details>
<summary><strong>5. How do you combat hindsight bias when reconstructing an incident timeline?</strong></summary>

Anchor every entry strictly to what responders could observe at that exact UTC timestamp (logs, alerts, Slack messages), never what was learned hours later.
</details>

<details>
<summary><strong>6. What is a "Near Miss" and should it receive a post-mortem?</strong></summary>

An incident caught just before customer impact (or burning `< 0.1%` of budget)—yes, near misses reveal latent systemic gaps before a real SEV-1 strikes.
</details>

---

## Summary

- **Fix systems, not people:** Blameless post-mortems create psychological safety that accelerates incident reporting and uncovers structural gaps.
- **Excavate with 5 Whys:** Trace human triggers to missing IAM, CI validation, or observability guardrails without hindsight bias.
- **Ship 3-tier action items with SLAs:** Pair Preventative, Detective, and Mitigative tickets with named owners and 14d/30d SLAs that preempt feature work.
- **Next:** Move to [07-capacity-planning-and-toil-reduction](../07-capacity-planning-and-toil-reduction/README.md) to automate repetitive operational work and size capacity mathematically.

---

## Further Reading & Sources

- *Site Reliability Engineering* (Beyer et al., O'Reilly) — Chapter 15: Postmortem Culture
- *The Field Guide to Understanding 'Human Error'* (Sidney Dekker)
- Etsy's Debriefing Facilitation Guide — [codeascraft.com](https://www.etsy.com/codeascraft/blameless-postmortems-and-a-just-culture/)
- Google SRE Workbook — [sre.google/workbook/postmortem-culture](https://sre.google/workbook/postmortem-culture/)

---

## Next

Continue to **[07-capacity-planning-and-toil-reduction](../07-capacity-planning-and-toil-reduction/README.md)** to eliminate repetitive operational toil and engineer predictive capacity into your microservice architecture.
