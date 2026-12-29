# On-Call Engineering in Depth

<!-- hero: hld -->
**Track 20: SRE Practices · Lesson 5 of 9** · Prerequisites: [03-slo-dashboards-and-burn-rate-alerts](../03-slo-dashboards-and-burn-rate-alerts/README.md)

> [!sixty]
> 1. **Cap paging at $\le 2$ actionable incidents per 12-hour shift.** Beyond two pages, sleep deprivation degrades judgment to the equivalent of 0.05% blood alcohol and guarantees missed outages or fat-fingered commands.
> 2. **Target $\ge 85\%$ Signal-to-Noise Ratio (SNR).** If $> 15\%$ of pages are non-actionable false alarms, engineers silence notifications; if SNR drops below `50%`, SRE exercises **Pager Handback** to Dev.
> 3. **Every paging alert must carry a verified `runbook_url`.** At 3 AM under sleep inertia, engineers need copy-pasteable verification, rollback, and escalation commands—not guesswork.
> 4. **Size rotations for sustainability: 6–8+ engineers (or 12–18 for Follow-the-Sun).** Small 4-person rotations put engineers on call 25% of their lives and cause rapid burnout.
> 5. **Group and inhibit cascading alerts in Alertmanager.** A single database outage should produce one grouped page, not 45 downstream microservice pages.

> [!TIP]
> **The Golden Rule of Sustainable On-Call:**
> **If an on-call engineer is paged more than twice per shift, the system is broken, not the engineer.** Frequent pages cause cognitive fatigue, sleep deprivation, and operational burnout. SRE enforces an upper bound of **maximum 2 actionable incidents per 12-hour shift**. If an application exceeds this noise threshold, SRE has the contractual authority to hand the pager directly back to the feature development team until stability is restored.

## Roadmap

Even the best SLO burn-rate alerts fail if the human response system is built on heroics, 4-person rotations, and undocumented 3 AM debugging. Sustainable on-call treats cognitive load and sleep as bounded engineering resources.

After this lecture you will be able to:
- Size single-site Primary/Secondary and global Follow-the-Sun rotations to prevent burnout.
- Audit on-call health quantitatively using Pages/Shift ($\le 2$) and Signal-to-Noise Ratio ($\ge 85\%$), and enforce Pager Handback when breached.
- Author production-grade runbooks with rapid verification, safe rollback, and escalation paths.
- Configure Alertmanager `group_by` and `inhibit_rules` and enforce post-night-page sleep compensation.

> [!key]
> Protect on-call engineers with symptom-only paging ($\le 2$ pages/12h shift, $\ge 85\%$ SNR), verified `runbook_url` links, mandatory 8-hour sleep compensation, and contractual Pager Handback when services become noisy.

<!-- play: learn-obs-budget-lab -->

---

## 1. What Sustainable On-Call Is, and What It Isn't

On-call is the operational feedback loop between production software and engineering ownership. Well-architected on-call systems enable calm, rapid mitigation using verified runbooks and clear escalation paths.

Sustainable on-call is **not** "hero culture" where a single exhausted engineer sleeps next to a laptop for 7 days straight, silencing 25 false alarms a night and still attending 9:00 AM standups. Heroics mask systemic rot and inevitably end in burnout resignations and missed P1 outages.

| Term | Precise Meaning | Concrete Example |
| :--- | :--- | :--- |
| **Primary On-Call** | The engineer carrying the high-priority pager, protected from sprint tickets and meetings. | Acknowledges P1/P2 pages within 5 minutes and leads immediate mitigation. |
| **Secondary On-Call** | Immediate backup for escalation, shadowing, and non-paging P3/P4 operational work. | Takes over automatically if Primary fails to acknowledge within 10 minutes. |
| **Follow-the-Sun (FTS)** | Multi-region rotation across APAC, EMEA, and AMER hubs so nobody works overnight. | 8-hour daytime handoffs between Singapore, London, and San Francisco. |
| **Runbook** | A verified, copy-pasteable operational playbook linked directly in every paging alert. | `https://wiki.internal/ops/api-high-error` with `kubectl` triage and rollback commands. |
| **Pager Handback** | Contractual transfer of on-call duty from SRE back to Product Dev when noise exceeds limits. | Service averages $> 2$ pages/shift for 14 days -> Dev carries pager until fixed. |

### Why It Matters

1. **Sleep Deprivation Destroys Incident Judgment:** Research shows 18+ hours of wakefulness impairs cognitive performance comparably to a 0.05% blood-alcohol level—guaranteeing fat-fingered commands during a 3 AM database outage.
2. **Alert Fatigue Causes Missed Real Outages:** When 90% of pages are non-actionable ("disk 80% on staging"), engineers reflexively silence their phones and sleep through a real P1 production failure.
3. **Creates Direct Incentives to Fix Root Causes:** When engineers who write buggy code or skip runbooks feel the pain of carrying the pager (or lose SRE support via pager handback), reliability gets prioritized immediately.

---

## 2. Anatomy: On-Call Topologies & Escalation Flow

```mermaid
flowchart TD
    FTS["Follow-the-Sun\n(APAC / EMEA / AMER 8h)"]
    PS["Primary & Secondary\n(Local + Backup)"]
    Guarantees["Shift Guarantees:\n- Max 2 incidents / 12h\n- Sleep comp time\n- 100% Runbook links"]

    FTS --> Guarantees
    PS --> Guarantees
```

### Escalation Path Mechanics

```mermaid
sequenceDiagram
    autonumber
    participant Alert as Alertmanager / PD
    participant Pri as Primary On-Call
    participant Sec as Secondary On-Call

    Alert->>Pri: Phone Call & SMS at T=0m
    Note over Pri: Must acknowledge within 5m
    Alert->>Sec: Auto-escalates if unacked at T=10m
    Note over Sec: Escalates to Incident Lead at T=20m
```

### Anatomy of a Production-Grade Runbook

Every firing page **must** include a `runbook_url` annotation. Expecting a sleepy engineer at 3:30 AM to invent debugging commands from memory is an operational hazard:

```text
+-------------------------------------------------------------------------+
| RUNBOOK: ErrorBudgetBurnRateFast (checkout-api)                         |
+-------------------------------------------------------------------------+
| 1. METADATA & SLO IMPACT                                                |
|    - Severity: P1 Critical | Burn Rate: > 14.4x (2% budget/hr)          |
| 2. USER SYMPTOMS & BLAST RADIUS                                         |
|    - Shoppers receive HTTP 500 on POST /checkout (~$12,000/min impact)  |
| 3. RAPID VERIFICATION (< 2 MINUTES)                                     |
|    $ kubectl get pods -n prod -l app=checkout-api                       |
|    $ kubectl logs -n prod -l app=checkout-api --tail=100                |
| 4. IMMEDIATE MITIGATION (STOP THE BLEEDING)                             |
|    Option A: Roll back latest deploy (if < 30m old)                     |
|      $ kubectl rollout undo deployment/checkout-api -n prod             |
|    Option B: Toggle circuit-breaker feature flag                        |
|      $ curl -X POST http://admin.internal/flags/mock-recommendations    |
| 5. ESCALATION                                                           |
|    - Slack: #inc-checkout | IC: @oncall-sre-lead | DBA: +1-555-0199     |
+-------------------------------------------------------------------------+
```

> [!WARNING]
> **The #1 Trap: Paging on Causes Instead of User Symptoms**
> Paging an engineer at 2 AM because `CPU > 85%` or `single_pod_restarted` when Kubernetes already rescheduled the pod and user SLOs are 100% green is pure operational vandalism. Page **only** on user-impacting SLO burn rates or imminent existential saturation (e.g., disk full in $< 2\text{h}$).

> [!model]
> Think of an on-call rotation as **an aviation cockpit crew**: Primary flies the mitigation, Secondary backs up within 10 minutes, every alarm links to a laminated checklist (runbook), and mandatory rest rules ground anyone who just flew an overnight emergency.

> [!pitfall]
> **Allowing "alert fatigue debt" to accumulate without deleting noisy rules.** Every non-actionable page left unfixed trains engineers to ignore PagerDuty—make deleting or tuning a false-alarm rule a mandatory outcome of every shift handoff.

---

## 3. Mathematical Model: Rotation Sizing, Signal-to-Noise, and Sleep Debt

### 1. Minimum Healthy Rotation Size

To keep on-call burden sustainable (e.g., an engineer is Primary at most once every $N$ weeks, with $k = 2$ engineers per shift for Primary + Secondary):

$$N_{\text{engineers}} \ge \frac{H_{\text{coverage}}}{H_{\text{shift}}} \times F_{\text{frequency}} \times \text{Overlap}$$

For a single-site 24/7 rotation ($1\text{ week}$ shifts, Primary + Secondary, target on-call at most 1 week in 6):
- **Minimum team size:** At least **6–8 engineers** for Primary-only, or **8–12 engineers** for independent Primary + Secondary without double-duty fatigue.
- **Follow-the-Sun (FTS):** Requires at least **4–6 engineers per regional hub** $\times 3$ hubs $= \mathbf{12 - 18}$ engineers globally.

### 2. Signal-to-Noise Ratio (SNR) & Noise Budget

$$\text{SNR} = \frac{N_{\text{actionable pages}}}{N_{\text{total pages}}} \times 100\%, \qquad \text{Pages per Shift} = \frac{N_{\text{total pages}}}{N_{\text{shifts}}}$$

### Worked Numerical Example

Over a 14-day sprint (28 twelve-hour shifts), `staging-worker` and `checkout-api` generate **42 total pages**:
- `10` pages required human intervention (deploy rollback, DB failover).
- `32` pages auto-resolved within 2 minutes or were non-prod warnings.

1. **Signal-to-Noise Ratio:**
   $$\text{SNR} = \frac{10}{42} \times 100\% = 23.8\% \quad (\text{Critical failure! Target } \ge 85\%)$$
2. **Average Pages per 12h Shift:**
   $$\text{Pages/Shift} = \frac{42}{28} = 1.5 \text{ overall, with nights spiking to } 6 \text{ pages/shift}$$
3. **Policy Action:** Because $\text{SNR} < 50\%$ and night shifts exceed the **2 pages/shift cap**, SRE triggers **Pager Handback** for `staging-worker` to the feature team until noisy alerts are deleted or fixed.

---

## 4. Metrics & Percentiles

| Metric | Meaning | Alert / Escalate When |
| :--- | :--- | :--- |
| **Pages per 12h Shift** | Total PagerDuty notifications received during a shift. | $> 2$ pages/shift (triggers toil review / pager handback). |
| **Signal-to-Noise Ratio (SNR)** | Percentage of pages requiring genuine human engineering action. | $< 80\%$ over a 14-day rolling window. |
| **MTTA (Mean Time To Ack)** | Elapsed time from page dispatch to engineer acknowledgment. | $> 5\text{ minutes}$ (escalate to Secondary at 10m). |
| **Off-Hours Page Percentage** | Fraction of pages occurring between 22:00 and 06:00 local time. | $> 30\%$ indicates missing Follow-the-Sun or batch-job bugs. |
| **Runbook Coverage (%)** | Percentage of paging alert rules with a verified `runbook_url`. | $< 100\%$ (block alert rule PRs in CI). |
| **Self-Healing Rate** | Percentage of alerts auto-resolved by K8s/scripts without human paging. | Track upward trend quarterly; goal is $> 90\%$ of transient faults. |

### Worked Example: Calculating On-Call Cost of a Flaky Cron Job

A nightly billing cron job spikes memory for 4 minutes every night at 02:00 AM, triggering a 3-minute static `Memory > 90%` page. Over a 30-day month, that single misconfigured alert causes **30 sleep-disrupting pages**—burning 15+ hours of sleep compensation time and dropping team SNR below 40%. Demoting it to a Slack warning or fixing the batch chunk size recovers 100% of that human capacity.

---

## 5. Compounding & Failure Modes

How on-call dysfunction compounds across an engineering organization:

| On-Call Anti-Pattern | Immediate Symptom | 3-Month Compounding Failure Mode |
| :--- | :--- | :--- |
| **Paging on Non-Actionable Noise** | 5–15 pages/night; engineers ack and go back to sleep. | Engineers mute PagerDuty; a real P1 DB outage goes unacknowledged for hours. |
| **No Sleep Compensation** | Exhausted engineer attends 9 AM standup and writes code. | Introduces new production bugs during daytime, creating more night pages. |
| **Small Rotation ($< 5$ people)** | On call every 3rd or 4th week; zero recovery time. | Senior engineers resign; shrinking rotation increases burden on remaining staff. |
| **Missing Runbooks** | 45-minute MTTD/MTTR while hunting logs at 3 AM. | Panic-driven guesswork causes accidental data deletion during mitigation. |

---

## 6. Numbers Every Engineer Must Know

| Item | Typical Value | Implication |
| :--- | :--- | :--- |
| **Max Pages per 12h Shift** | $\le 2$ incidents | Hard SRE sustainability ceiling before pager handback activates. |
| **Primary Ack SLA** | 5 minutes | Escalates to Secondary at 10m, Engineering Manager at 20m. |
| **Minimum Rotation Size** | $\ge 6 - 8$ engineers | Smaller rotations guarantee burnout within 2 quarters. |
| **Target Signal-to-Noise** | $\ge 85\%$ actionable | Every non-actionable page must be deleted, tuned, or automated post-shift. |
| **Mandatory Sleep Rest** | 8 hours post-incident | Paged at 3 AM? Excused from work until at least 1:00 PM. |
| **Runbook Verification** | Quarterly GameDay | Untested runbooks rot as infrastructure and CLI flags evolve. |

---

## 7. Protocol / Mechanism Deep Dive: Shift Handoff & Alert Deduplication

A formal written handoff prevents context loss between shifts:

```markdown
# SRE On-Call Shift Handoff Report
- **Date**: 2026-11-10 | **Outgoing**: @alice | **Incoming**: @bob
- **Rotation**: Primary EMEA (08:00 - 20:00 UTC)

## 1. Incidents During Shift
| ID | Severity | Service | Root Cause | Status |
| :--- | :--- | :--- | :--- | :--- |
| INC-9041 | P2 | checkout-api | Redis timeout | Mitigated (Rolled back v1.4.1) |

## 2. Active Alertmanager Silences
- `NodeMemoryHigh` on `worker-prod-08` (Expires: 22:00 UTC - kernel upgrade)

## 3. Planned Changes & Flaky Alerts
- `order-db` schema migration at 22:00 UTC (@db-team).
- `KafkaConsumerLagWarning` flapped twice (45s); needs threshold review.
```

| Question | SRE Design Answer |
| :--- | :--- |
| **What does Alertmanager `group_by` do?** | Groups related firing alerts (e.g., 50 pod alerts from one zone outage) into **one single page** instead of 50 simultaneous phone calls. |
| **Why protect Primary On-Call from sprint work?** | Interrupt-driven work destroys deep focus; Primary should focus 100% on incidents, alert tuning, and automating away yesterday's pages. |
| **How do you train junior engineers safely?** | Pair them as **Secondary On-Call** shadowing a senior Primary during daytime shifts for 2–4 rotations before going solo. |
| **When NOT to use Follow-the-Sun?** | When your engineering org is in a single timezone with $< 12$ engineers; use a well-protected Primary/Secondary rotation with strict sleep compensation instead. |

---

## 8. Hierarchical Budgets & Design Rules

| Slice | Rule | Control |
| :--- | :--- | :--- |
| **Noise Budget** | Max 2 pages per 12h shift; $> 2$ triggers mandatory post-shift alert triage. | Weekly PagerDuty / Alertmanager audit script. |
| **Alert Grouping** | Group alerts by `[cluster, service, alertname]` with `group_wait: 30s`, `group_interval: 5m`. | Alertmanager `route:` configuration. |
| **Runbook Gate** | Zero alerts may route to PagerDuty without a valid `runbook_url` annotation. | CI `promtool` + custom YAML linter. |
| **Sleep Protection** | Any page between 22:00–06:00 grants automatic morning-off compensation. | Team calendar + Secondary morning cover. |
| **Production Readiness** | New services must pass an SRE Production Readiness Review (PRR) before SRE takes the pager. | PRR checklist (SLOs, runbooks, dashboards, rollbacks). |

---

## 9. Top Mitigations for On-Call Burnout

1. **Enforce the 2-Page-Per-Shift Cap & Pager Handback:** Make noisy services the development team's problem until they fix root causes.
2. **Delete or Demote Non-Actionable Alerts Every Monday:** Review every page from the past week in a 30-minute "Alert Scrub" meeting; if no human action was needed, delete or downgrade to Slack/Jira.
3. **Configure Alertmanager Grouping & Inhibition:** Prevent cascading dependency storms (1 DB crash -> 40 microservice alerts) from generating 40 separate pages.
4. **Mandate Sleep Compensation & Secondary Cover:** Never expect an engineer who fought a 3 AM outage to attend a 9 AM planning meeting.
5. **Invest 50% of On-Call Time in Automation:** Give the Primary On-Call zero feature tickets so they can immediately automate whatever paged them.
6. **Require Verified Runbooks for Every Page:** Include exact `kubectl`, `curl`, and rollback commands that work via copy-paste under stress.

---

## 10. Production Reference / War Story: The Burnout Cascade (`INC-3301`)

```text
INCIDENT SUMMARY: INC-3301
SEVERITY: P1 - Organizational Collapse
IMPACT: 3 senior engineers resigned within 6 weeks; critical database corruption went unaddressed for 6 hours.
ROOT CAUSE: Legacy cluster emitted 35 non-actionable alerts per night; no sleep compensation or noise cap existed.
```

### Incident Timeline

**Phase 1: Unfiltered Pager Fatigue**

```mermaid
sequenceDiagram
    autonumber
    participant App as Staging & Prod
    participant AM as Unfiltered AM
    participant Eng as On-Call Alice

    Note over Eng: 7d on-call + 9am-6pm sprint tickets
    App->>AM: Staging disk at 82% (01:15 AM)
    AM->>Eng: Page Alice (false alarm)
    App->>AM: Batch memory spike (02:45 AM)
    AM->>Eng: 28 pages overnight
```

**Phase 2: Missed P1 & Attrition**

```mermaid
sequenceDiagram
    autonumber
    participant AM as Alertmanager
    participant Eng as On-Call Alice
    participant Lead as VP of Eng

    Note over AM,Eng: Day 5: Real P1 prod DB failure fires
    Note over Eng: Alice silences phone -> DB down 6 hours
    Eng->>Lead: Alice + 2 senior engineers resign
```

### Root Cause & Fix

- **The Breakdown:** Alerts fired on internal causes (`disk > 80%`, staging pods) instead of customer SLO impact; zero sleep compensation; no limit on pages per shift.
- **The Remediation:**
  1. Instituted the **Pager Handback Rule**: $> 2$ pages/night returns the pager to the dev team.
  2. Enforced **Mandatory Sleep Compensation**: any page between 22:00 and 06:00 excuses the engineer until 13:00.
  3. Demoted 85% of cause-based alerts to asynchronous Jira tickets or Slack digests.

---

## 11. Multi-Language Production Code Tabs: On-Call Health Audit & Alert Deduplicator

````carousel
```go
// oncall_audit.go
package main

import (
	"fmt"
	"sort"
)

type Incident struct {
	Service    string
	Actionable bool
}

func AuditShiftHealth(logs []Incident) {
	total := len(logs)
	actionable := 0
	counts := make(map[string]int)

	for _, inc := range logs {
		if inc.Actionable {
			actionable++
		}
		counts[inc.Service]++
	}

	snr := float64(actionable) / float64(total) * 100.0
	fmt.Printf("=== SRE ON-CALL HEALTH AUDIT ===\n")
	fmt.Printf("Total Pages: %d | Actionable: %d | SNR: %.1f%%\n", total, actionable, snr)

	type kv struct {
		Svc   string
		Count int
	}
	var sorted []kv
	for k, v := range counts {
		sorted = append(sorted, kv{k, v})
	}
	sort.Slice(sorted, func(i, j int) bool { return sorted[i].Count > sorted[j].Count })

	for _, item := range sorted {
		fmt.Printf("  - %-20s %d pages\n", item.Svc, item.Count)
	}
	if total > 2 || snr < 50.0 {
		fmt.Printf("POLICY VIOLATION: Recommend pager handback for '%s'!\n", sorted[0].Svc)
	}
}

func main() {
	AuditShiftHealth([]Incident{
		{"checkout-api", true}, {"staging-worker", false},
		{"staging-worker", false}, {"staging-worker", false},
		{"payment-gateway", true}, {"staging-worker", false},
	})
}
```
<!-- slide -->
```typescript
// oncall_audit.ts
interface IncidentLog {
  service: string;
  timestamp: string;
  actionable: boolean;
}

export function auditShiftHealth(incidents: IncidentLog[]): void {
  const total = incidents.length;
  const actionable = incidents.filter((i) => i.actionable).length;
  const snr = total > 0 ? (actionable / total) * 100 : 100;

  const byService = new Map<string, number>();
  for (const inc of incidents) {
    byService.set(inc.service, (byService.get(inc.service) ?? 0) + 1);
  }

  const ranked = [...byService.entries()].sort((a, b) => b[1] - a[1]);
  console.log(`Total Pages: ${total} | Actionable: ${actionable} | SNR: ${snr.toFixed(1)}%`);
  for (const [svc, count] of ranked) {
    console.log(`  - ${svc.padEnd(20)} ${count} pages`);
  }

  if (total > 2 || snr < 50) {
    console.warn(`HANDBACK RECOMMENDED: Return pager for '${ranked[0]?.[0]}' to dev team.`);
  }
}

auditShiftHealth([
  { service: 'checkout-api', timestamp: '2026-11-10T02:15:00Z', actionable: true },
  { service: 'staging-worker', timestamp: '2026-11-10T03:20:00Z', actionable: false },
  { service: 'staging-worker', timestamp: '2026-11-10T04:10:00Z', actionable: false },
  { service: 'staging-worker', timestamp: '2026-11-10T05:00:00Z', actionable: false },
]);
```
<!-- slide -->
```python
# oncall_audit.py
from collections import Counter

INCIDENT_LOGS = [
    {"service": "checkout-api", "timestamp": "2026-11-10T02:15:00Z", "actionable": True},
    {"service": "staging-worker", "timestamp": "2026-11-10T03:20:00Z", "actionable": False},
    {"service": "staging-worker", "timestamp": "2026-11-10T04:10:00Z", "actionable": False},
    {"service": "staging-worker", "timestamp": "2026-11-10T05:00:00Z", "actionable": False},
    {"service": "payment-gateway", "timestamp": "2026-11-10T06:12:00Z", "actionable": True},
    {"service": "staging-worker", "timestamp": "2026-11-10T07:15:00Z", "actionable": False},
]


def audit_shift_health(incidents: list[dict]) -> None:
    total_pages = len(incidents)
    actionable_pages = sum(1 for inc in incidents if inc["actionable"])
    unactionable_pages = total_pages - actionable_pages
    snr = (actionable_pages / total_pages * 100.0) if total_pages else 100.0
    service_counts = Counter(inc["service"] for inc in incidents)

    print("=== SRE ON-CALL HEALTH AUDIT ===")
    print(f"Total Pages: {total_pages} | Actionable: {actionable_pages} | Noise: {unactionable_pages}")
    print(f"Signal-to-Noise Ratio: {snr:.1f}%\n")

    for svc, count in service_counts.most_common():
        print(f"  - {svc:<20} {count} pages")

    if total_pages > 2 or snr < 50.0:
        worst_offender = service_counts.most_common(1)[0][0]
        print(f"\nSRE VIOLATION: Hand pager for '{worst_offender}' back to dev team!")
    else:
        print("\nShift met all SRE sustainability criteria.")


if __name__ == "__main__":
    audit_shift_health(INCIDENT_LOGS)
```
<!-- slide -->
```csharp
// OnCallAudit.cs
using System;
using System.Collections.Generic;
using System.Linq;

public record IncidentLog(string Service, bool Actionable);

public static class OnCallAudit
{
    public static void AuditShift(IReadOnlyList<IncidentLog> logs)
    {
        int total = logs.Count;
        int actionable = logs.Count(l => l.Actionable);
        double snr = total > 0 ? (double)actionable / total * 100.0 : 100.0;

        Console.WriteLine($"Total Pages: {total} | Actionable: {actionable} | SNR: {snr:F1}%");
        var ranked = logs.GroupBy(l => l.Service)
                         .Select(g => (Service: g.Key, Count: g.Count()))
                         .OrderByDescending(x => x.Count)
                         .ToList();

        foreach (var item in ranked)
            Console.WriteLine($"  - {item.Service,-20} {item.Count} pages");

        if (total > 2 || snr < 50.0)
            Console.WriteLine($"HANDBACK RECOMMENDED: Return '{ranked[0].Service}' pager to dev team.");
    }

    public static void Main()
    {
        AuditShift(new[]
        {
            new IncidentLog("checkout-api", true),
            new IncidentLog("staging-worker", false),
            new IncidentLog("staging-worker", false),
            new IncidentLog("staging-worker", false),
        });
    }
}
```
````

---

## 12. Hands-On CLI Verification Workflows

### Step 1: Verify Firing Alerts Include Valid `runbook_url` Annotations

```bash
curl -s http://localhost:9093/api/v2/alerts | jq '
  .[] | {
    alertname: .labels.alertname,
    service: .labels.service,
    severity: .labels.severity,
    runbook: .annotations.runbook_url
  }'
```

**Expected Output:**
```json
{
  "alertname": "ErrorBudgetBurnRateFast",
  "service": "checkout-service",
  "severity": "page",
  "runbook": "https://wiki.internal/ops/runbooks/api-high-error"
}
```

### Step 2: List Active Alertmanager Silences Before Shift Handoff

```bash
curl -s http://localhost:9093/api/v2/silences | jq '.[] | select(.status.state=="active") | {id, createdBy, endsAt, comment}'
```

### Step 3: Check `amtool` Alert Routing Simulation

```bash
amtool config routes test --config.file=alertmanager.yml severity=page service=checkout-api
```

---

## 13. Common Mistakes to Avoid

1. **Paging on Non-Actionable Warnings (`disk > 75%`, staging pods):** Trains engineers to ignore their pagers.
2. **Expecting Full Workdays After 3 AM Outages:** Sleep-deprived engineers cause secondary daytime outages.
3. **Missing `runbook_url` on Paging Alerts:** Forces exhausted engineers to guess `kubectl` commands under pressure.
4. **Running an On-Call Rotation With Fewer Than 6 Engineers:** Guarantees burnout and resignations within months.
5. **Skipping Written Shift Handoffs:** Incoming engineers get blindsided by active silences or ongoing migrations.
6. **Assigning Feature Sprint Tickets to Primary On-Call:** Prevents the on-call engineer from fixing the root causes of pages.
7. **Failing to Group Alerts in Alertmanager:** Sends 50 separate phone calls for one zone outage.

---

## 14. Key Terms Glossary

| Key Term | Definition |
| :--- | :--- |
| **Primary On-Call** | First responder carrying the high-priority pager; shielded from feature sprint work. |
| **Secondary On-Call** | Backup responder for escalation, shadowing, and non-paging P3/P4 tickets. |
| **Follow-the-Sun (FTS)** | Global 3-hub rotation (APAC/EMEA/AMER) eliminating overnight shifts. |
| **Signal-to-Noise Ratio** | Percentage of pages corresponding to real, actionable user-impacting incidents. |
| **Alert Fatigue** | Desensitization caused by excessive false/noisy pages, leading to missed P1s. |
| **Runbook** | Verified step-by-step triage and mitigation guide linked directly inside an alert. |
| **Pager Handback** | Policy transferring on-call back to feature developers when a service violates noise caps. |
| **MTTA** | Mean Time To Acknowledge; average time from alert dispatch to human acknowledgment. |
| **Shift Handoff** | Structured written transfer of active incidents, silences, and planned changes. |
| **Production Readiness Review** | Formal SRE gate verifying SLOs, runbooks, and rollbacks before onboarding a service. |

---

## 15. System Design & SRE Interview Questions & Answers

### Basic Conceptual Questions

<details>
<summary><strong>Q1: What is the Google SRE limit on pages per shift, and why does it exist? [BASIC]</strong></summary>

SRE caps actionable pages at **maximum 2 incidents per 12-hour shift**. Beyond 2 pages, engineers suffer cognitive fatigue, lose time to automate away root causes, and experience rapid burnout.
</details>

<details>
<summary><strong>Q2: What is the difference between Primary and Secondary on-call engineers? [BASIC]</strong></summary>

- **Primary On-Call:** Carries the live pager, acknowledges within 5 minutes, leads active incident mitigation, and has zero sprint feature commitments.
- **Secondary On-Call:** Acts as automatic escalation backup (at 10m), shadows complex incidents, and handles routine P3/P4 operational tickets.
</details>

<details>
<summary><strong>Q3: Why must every paging alert include a `runbook_url`? [BASIC]</strong></summary>

At 3:00 AM under adrenaline and sleep inertia, engineers should not invent debugging commands from memory. A verified runbook provides copy-pasteable verification queries, safe rollback commands, and escalation contacts to slash MTTR.
</details>

<details>
<summary><strong>Q4: What is Follow-the-Sun on-call rotation? [BASIC]</strong></summary>

A global rotation spanning 3 regional hubs (typically APAC, EMEA, AMER) where each hub handles production during its local daytime business hours and hands off every 8 hours—eliminating overnight sleep disruption completely.
</details>

### Scenario-Based Architecture Questions

<details>
<summary><strong>Q5: An engineer is paged at 3:15 AM and finishes mitigation at 4:30 AM. What is the mandatory next step? [SCENARIO]</strong></summary>

1. Hand the primary pager to Secondary cover for the rest of the night.
2. Log a brief handoff note in the incident channel.
3. Take **mandatory sleep compensation**: the engineer is excused from 9:00 AM standup and all work until at least 1:00 PM (minimum 8 hours uninterrupted rest).
</details>

<details>
<summary><strong>Q6: Under what conditions should an SRE team hand the pager back to the developers? [SCENARIO]</strong></summary>

When a service violates sustainability contracts: (1) averages $> 2$ pages per 12h shift over 14 days, (2) has $< 50\%$ Signal-to-Noise Ratio (mostly non-actionable noise), or (3) repeatedly pages without verified runbooks or rollback safety. Dev carries the pager until passing a Production Readiness Review.
</details>

<details>
<summary><strong>Q7: A single database crash triggers 45 microservice alerts simultaneously, flooding PagerDuty. How do you fix this? [SCENARIO]</strong></summary>

Configure Alertmanager **`group_by`** (e.g., `group_by: ['cluster', 'alertname']` with `group_wait: 30s`) to collapse duplicate notifications into one summary page, and add **`inhibit_rules`** so a firing `DatabaseDown` alert suppresses downstream `ServiceHighErrorRate` pages.
</details>

<details>
<summary><strong>Q8: Your team only has 4 engineers and must provide 24/7 on-call coverage. What is the risk and how do you mitigate it? [SCENARIO]</strong></summary>

With 4 engineers, each person is on call 25% of their life (1 week every month), leading to rapid burnout. Mitigations: (1) aggressively eliminate all non-SLO pages so shifts have near-zero night pages, (2) enforce strict sleep compensation, and (3) hire or merge rotations with an adjacent platform team to reach $\ge 6 - 8$ engineers.
</details>

### Advanced & Tricky Interview Questions

<details>
<summary><strong>Q9: How do you measure whether your on-call rotation is healthy quantitatively? [TRICKY]</strong></summary>

Track four weekly metrics: (1) **Pages/shift** ($\le 2$), (2) **Signal-to-Noise Ratio** ($\ge 85\%$ actionable), (3) **Off-hours page share** ($< 30\%$), and (4) **Post-incident alert deletion rate** (every false alarm results in a merged PR deleting or tuning the rule).
</details>

<details>
<summary><strong>Q10: Why do some SRE orgs intentionally inject a "Pager Test" during onboarding or GameDays? [TRICKY]</strong></summary>

Silent failures in Alertmanager -> PagerDuty -> Phone routing (expired API keys, DND phone settings, broken webhook URLs) are often discovered only during a real P1 outage. Scheduled daytime synthetic test pages verify the entire notification pipeline end-to-end.
</details>

<details>
<summary><strong>Q11: What is the difference between a Runbook and a Playbook, and how do you prevent Runbook Rot? [TRICKY]</strong></summary>

A **Runbook** covers tactical, per-alert technical steps (verify, rollback, mitigate), while a **Playbook** covers broader organizational/coordination procedures (SEV-1 comms, legal escalation). Prevent Runbook Rot by exercising runbooks during quarterly Chaos GameDays and updating them as a mandatory post-mortem action item whenever a command fails during an incident.
</details>

<details>
<summary><strong>Q12: How should an on-call engineer spend their daytime hours when no active incidents are firing? [TRICKY]</strong></summary>

Never assign them critical-path sprint feature work. They should spend 100% of quiet shift hours on **operational engineering**: tuning noisy alerts, automating manual runbook commands into self-healing scripts, reviewing upcoming risky deployments, and clearing P3/P4 reliability debt.
</details>

---

> [!cheatsheet] On-Call Engineering in Depth — Master Cheat Sheet
> ### 1. Sustainability Bounds
> - `Pages / 12h Shift <= 2` — Max actionable incidents per shift
> - `Signal-to-Noise Ratio >= 85%` — `Actionable Pages / Total Pages * 100%`
> - `Ack SLA`: Primary `5m` -> Secondary `10m` -> Incident Lead `20m`
> - `Min Rotation Size`: `6–8` engineers single-site; `12–18` for Follow-the-Sun
>
> ### 2. Non-Negotiable Policies
> - Page **only** on user-facing SLO burn or imminent saturation, never raw CPU/pod restarts
> - 100% of paging alerts must include a verified `runbook_url`
> - Mandatory 8-hour sleep compensation after any night page (`22:00–06:00`)
> - **Pager Handback:** `> 2 pages/shift` or `< 50% SNR` returns the pager to Dev
>
> ### 3. Shift Handoff Checklist
> - [ ] Active P1/P2 incidents and ongoing mitigations documented
> - [ ] Active Alertmanager silences reviewed with expiration times
> - [ ] Scheduled DB or infrastructure changes tonight flagged
> - [ ] Flaky or non-actionable alerts queued for deletion/tuning

---

## Interview questions

> [!interview]
> **Under what conditions should an SRE team trigger Pager Handback to developers?**  
> When a service violates sustainability contracts: averaging `> 2` pages per 12h shift over 14 days, dropping below `50%` Signal-to-Noise Ratio, or repeatedly paging without verified runbooks or safe rollback mechanisms. Dev carries the pager until passing a Production Readiness Review.

> [!interview]
> **A single database crash triggers 45 microservice alerts simultaneously, flooding PagerDuty. How do you fix this?**  
> Configure Alertmanager `group_by` (e.g., `['cluster', 'alertname']` with `group_wait: 30s`) to collapse duplicate notifications into one summary page, and add `inhibit_rules` so a firing `DatabaseDown` alert suppresses downstream `ServiceHighErrorRate` pages.

> [!interview]
> **How do you prevent Runbook Rot so 3 AM commands don't fail during a real outage?**  
> Treat runbooks as code in Git, exercise them during quarterly Chaos GameDays, and make updating stale runbook commands a mandatory post-mortem action item whenever a step fails during an incident.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question On-Call Engineering Quiz](/practice/quiz/learn-sre-04-on-call-in-depth/).

<details>
<summary><strong>1. What is the maximum sustainable number of actionable pages per 12-hour shift?</strong></summary>

`<= 2` actionable incidents per 12-hour shift.
</details>

<details>
<summary><strong>2. If 42 pages fired over 14 days and only 10 required human action, what is the Signal-to-Noise Ratio (SNR)?</strong></summary>

`10 / 42 * 100% = 23.8%` (well below the `>= 85%` target).
</details>

<details>
<summary><strong>3. What is the minimum team size for a healthy global Follow-the-Sun (FTS) rotation?</strong></summary>

`12–18` engineers (`4–6` engineers across each of 3 regional hubs: APAC, EMEA, AMER).
</details>

<details>
<summary><strong>4. What must an engineer do immediately after mitigating a 3:15 AM–4:30 AM page?</strong></summary>

Hand primary cover to Secondary for the rest of the night, log a brief handoff note, and take mandatory 8-hour sleep compensation (excused from 9 AM standup).
</details>

<details>
<summary><strong>5. Why is paging on `CPU > 85%` considered an operational anti-pattern?</strong></summary>

High CPU is an internal cause, not a user-facing symptom; if Kubernetes scales or SLOs remain green, paging wakes a human unnecessarily and fuels alert fatigue.
</details>

<details>
<summary><strong>6. How should an on-call engineer spend quiet daytime shift hours when no incidents are firing?</strong></summary>

Not on critical-path feature work, but on operational engineering: tuning noisy alerts, automating runbook steps, and clearing reliability debt.
</details>

---

## Summary

- **Protect human cognition:** Cap paging at `<= 2` incidents per 12h shift, enforce 8h sleep compensation, and size rotations to `>= 6–8` engineers (or `12–18` FTS).
- **Demand high signal:** Maintain `>= 85%` SNR with symptom-only alerts, Alertmanager `group_by`/`inhibit_rules`, and Pager Handback when services stay noisy.
- **Eliminate 3 AM guesswork:** Every page must carry a verified `runbook_url` with copy-pasteable verification, rollback, and escalation steps.
- **Next:** Move to [05-incident-response-process](../05-incident-response-process/README.md) to run structured Incident Command System (ICS) response during major outages.

---

## Further Reading & Sources

- **Beyer, Jones, Petoff, Murphy** — *Site Reliability Engineering* (O'Reilly), Chapter 11: Being On-Call.
- **Google SRE Workbook** — *Chapter 8: On-Call* & *Chapter 9: Incident Response*.
- **PagerDuty** — *Incident Response Documentation & Alert Fatigue Best Practices*.
- **Prometheus Alertmanager** — *Grouping, Inhibition, and Silences*.

---

## Next

Continue to **[05-incident-response-process](../05-incident-response-process/README.md)** to master the Incident Command System (ICS): leading high-severity production outages with structured coordination and calm discipline.
