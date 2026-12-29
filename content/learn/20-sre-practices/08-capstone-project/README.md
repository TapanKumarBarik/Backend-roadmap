# Capstone Project: Operating a Production Service as an SRE

<!-- hero: hld -->
**Track 20: SRE Practices · Lesson 9 of 9** · Prerequisites: [07-capacity-planning-and-toil-reduction](../07-capacity-planning-and-toil-reduction/README.md)

> [!sixty]
> 1. **Close the full SRE operational loop.** Wire user-centric SLIs/SLOs, automated CI/CD error-budget gates, dual-window burn-rate alerts, ICS incident response, and blameless post-mortems together.
> 2. **Composite serial availability beats individual component SLOs down.** Gateway (`99.95%`), Order (`99.95%`), and DB (`99.99%`) in series yield `99.89%`, missing a `99.90%` customer SLO.
> 3. **Chaos drills validate the pipeline before 3 AM.** Injecting an `8.5%` failure surge (`85x` burn rate) proves `CapstoneSLOBurnRateFast` fires within 2 minutes and clears within 5 minutes of rollback.
> 4. **Error-budget gates freeze features, never security or rollbacks.** Always support an audited `EMERGENCY_OVERRIDE` or `rollback`/`cve` bypass so outages can be mitigated immediately.
> 5. **P0/P1 post-mortem tickets must preempt feature work.** Named owners, Jira IDs, and 14d/30d SLAs turn drill findings into permanent reliability.

> [!TIP]
> **The Golden Rule of SRE Mastery:**
> **Reliability is not an accident of good code; it is an engineered operational discipline.** True Site Reliability Engineering is the complete operational loop: defining user-centric SLIs, defending error budgets with automated deployment gates, detecting catastrophic burn rates with multi-window alerts, leading outages through calm Incident Command, and turning failures into systemic resilience through blameless post-mortems.

## Roadmap

Individual SRE tools—Prometheus rules, Alertmanager routes, CI/CD scripts, and incident docs—only deliver reliability when they operate as one closed-loop control system. This capstone puts every discipline from Track 20 into action on a live Kubernetes microservice pair.

After this lecture you will be able to:
- Specify Availability (`99.90%`) and Latency (`p99 <= 400ms`) SLIs/SLOs and verify composite serial dependency math.
- Deploy `PrometheusRule` MWMBR alerts (`14.4x` `1h/5m`, `6x` `6h/30m`) and an automated CI/CD Error Budget Gate.
- Execute a live chaos drill (`DRILL-9901`), run ICS roles to roll back within `< 5 minutes`, and observe alert auto-resolution.
- Author a blameless 5 Whys post-mortem with Preventative, Detective, and Mitigative tickets plus toil-reduction automation.

> [!key]
> Wire SLIs/SLOs, MWMBR alerting, CI/CD error-budget gates, `< 5m` ICS rollback, and blameless post-mortems into one verified closed-loop operational system.

<!-- play: learn-obs-budget-lab -->

---

## 1. What End-to-End SRE Operations Is, and What It Isn't

Operating a production service as an SRE means closing the feedback loop between **deployment velocity** and **user-experienced reliability**. It is not passive dashboard watching; it is an automated control system.

| Term | Precise Meaning | Capstone Artifact |
| :--- | :--- | :--- |
| **SLI / SLO Contract** | Quantitative user-facing reliability target (Availability $99.90\%$, Latency $p99 \le 400\text{ms}$). | PromQL recording rules over `http_requests_total`. |
| **Multi-Burn-Rate Alert** | Dual-window alert ($1\text{h}/5\text{m}$ at $14.4\times$) that pages only when error budget is actively threatened. | `CapstoneSLOBurnRateFast` `PrometheusRule`. |
| **Error Budget Gate** | Automated CI/CD check that blocks non-reliability deploys when 30-day budget $\le 0\%$. | Multi-language `verify_budget` CLI gate. |
| **Incident Drill (ICS)** | Live chaos injection testing detection, IC/TL/CL roles, and $<5\text{m}$ rollback. | `chaos_drill.sh` + `kubectl rollout undo`. |
| **Blameless Post-Mortem** | Structured 5 Whys retrospective with Preventative, Detective, and Mitigative tickets. | `DRILL-9901` retrospective document. |

### Why It Matters

1. **Proves Closed-Loop Readiness:** Individual tools (Prometheus, Kubernetes, PagerDuty) fail if they are not wired together into a coherent operational loop.
2. **Validates Alerts Before Real Outages:** Chaos drills catch broken Alertmanager routes and silent threshold bugs during business hours rather than at 3 AM.
3. **Aligns Product & Platform Teams:** Shared error budgets replace subjective release arguments with objective, automated deployment policies.

---

## 2. Anatomy: System Architecture & Capstone Deliverables

**Step 1: Traffic Flow & Telemetry Scraping**

```mermaid
flowchart TD
    Client["Load Gen & Chaos Injector"]
    Ingress["API Gateway\n(ServiceMonitored)"]
    Backend["Order Processing\nService"]
    DB[("PostgreSQL")]
    Prom["Prometheus Engine\n(30d SLIs & 14.4x Burn)"]

    Client -->|HTTP| Ingress
    Ingress --> Backend --> DB
    Ingress -.->|/metrics| Prom
    Backend -.->|/metrics| Prom
```

**Step 2: SRE Governance & Error Budget Loop**

```mermaid
flowchart TD
    Prom["Prometheus Engine\n(30d SLIs & Burn Rate)"]
    Gate["CI/CD Budget Gate\n(Blocks if budget <= 0)"]
    AM["Alertmanager\n(P1 Page Routing)"]
    IC["Incident Command\n(Mitigate / Rollback)"]
    PM["Blameless Post-Mortem\n(5 Whys & Actions)"]

    Prom -->|30d budget| Gate
    Prom -->|Burn alert| AM
    AM -->|Page| IC
    IC -->|Closed| PM
```

### Capstone Deliverables & Verification Matrix

| Component | Required Deliverable | Passing Standard |
| :--- | :--- | :--- |
| **1. SLI & SLO Specification** | Formalized contract defining Availability ($99.90\%$) and Latency ($p99 \le 400\text{ms}$). | PromQL formulas verified against `/metrics`. |
| **2. Multi-Burn-Rate Alerting** | `PrometheusRule` implementing $14.4\times$ ($1\text{h}/5\text{m}$) and $6\times$ ($6\text{h}/30\text{m}$) burn alerts. | Prometheus marks alert `FIRING` within 2m of chaos injection. |
| **3. Automated Error Budget Gate** | CI/CD script querying 30-day error budget balance. | Exits non-zero when error budget $\le 0\%$, blocking release. |
| **4. Incident Response Drill** | End-to-end SEV-1 drill using Incident Command System (ICS). | Mitigation executed via rollback in $<5$ minutes. |
| **5. Blameless Post-Mortem** | Retrospective featuring 5 Whys and 3-tier action items. | Preventative, Detective, and Corrective Jira tickets assigned. |
| **6. Toil Reduction Automation** | Automated probe or dynamic `StorageClass` / HPA manifest. | Verified self-healing behavior in cluster. |

> [!WARNING]
> **The #1 Trap: Single-Window Burn-Rate Alerts.**
> Alerting on *only* a 1-hour window causes long alert-reset lag after you roll back (paging for 50 minutes after the fix). Alerting on *only* a 5-minute window triggers false pages on transient 2-second blips. Always pair a **long window** AND a **short window** (`ratio1h > 14.4*budget AND ratio5m > 14.4*budget`).

> [!model]
> Think of the **SRE Capstone loop as an automated thermostat and flight recorder**: PromQL SLIs measure cabin temperature, MWMBR alerts fire the alarm, ICS rolls back the faulty heater, CI/CD locks out risky changes until budget recovers, and the post-mortem upgrades the wiring.

> [!pitfall]
> **Promising a 99.95% customer SLO when three serial dependencies each have 99.95% SLOs.** In series, `0.9995^3 = 99.85%`, guaranteeing SLO breaches unless you lower the external promise or harden each tier to `>= 99.985%`.

---

## 3. Mathematical Model: Multi-Window Burn Rates & Composite SLOs

### 1. Burn Rate & Budget Consumption

For a service with availability $\text{SLO}$ (e.g., $0.999$) over a $30$-day window ($T = 720\text{ hours}$), the **Error Budget** is $E = 1 - \text{SLO} = 0.001$. The **Burn Rate** $B$ is:

$$B = \frac{e_{\text{actual}}}{1 - \text{SLO}}$$

The fraction of the 30-day error budget consumed over window $w$ (in hours) is:

$$\text{Budget Fraction} = \frac{B \cdot w}{720}$$

### 2. Remaining Error Budget Percentage

$$\text{Budget Remaining (\%)} = \left(1 - \frac{e_{30\text{d}}}{1 - \text{SLO}}\right) \times 100\%$$

### 3. Composite Multi-Service Availability

Because `API Gateway`, `Order Service`, and `PostgreSQL` sit in series on the checkout path, their availabilities multiply:

$$A_{\text{checkout}} = A_{\text{gateway}} \times A_{\text{order}} \times A_{\text{db}}$$

### Worked Numerical Example

1. **Why $14.4\times$ for 1-Hour / 5-Minute P1 Page?**
   At $B = 14.4$ for $w = 1\text{ hour}$:
   $$\text{Budget Consumed} = \frac{14.4 \times 1}{720} = \frac{14.4}{720} = 0.02 = 2.0\% \text{ of monthly budget}$$
   At $99.9\%$ SLO ($E = 0.001$), the firing error rate threshold is $14.4 \times 0.001 = 1.44\%$. During `DRILL-9901`, an $8.5\%$ error rate produces:
   $$B = \frac{0.085}{0.001} = 85.0\times \text{ burn rate}$$
   At $85\times$ burn, the entire 30-day budget vanishes in $720 / 85 = 8.47\text{ hours}$!
2. **Composite Availability Check:**
   If $A_{\text{gateway}} = 99.95\%$, $A_{\text{order}} = 99.95\%$, and $A_{\text{db}} = 99.99\%$:
   $$A_{\text{checkout}} = 0.9995 \times 0.9995 \times 0.9999 = 0.99890 \approx 99.89\%$$
   Notice that even when every component is $\ge 99.95\%$, the composite path *misses* a $99.90\%$ SLO unless each dependency targets $\ge 99.97\%$!

---

## 4. Metrics & Percentiles

| Metric | Meaning | Alert / Gate When |
| :--- | :--- | :--- |
| **5m / 1h Burn Rate** | Short + long error rate normalized to $(1 - \text{SLO})$. | $> 14.4\times$ (P1 page; burns 2% budget/hr). |
| **30m / 6h Burn Rate** | Medium-speed degradation burn rate. | $> 6.0\times$ (P2 page; burns 5% budget/6h). |
| **30d Budget Remaining** | Percentage of monthly error budget still unspent. | $\le 0\%$ (CI/CD gate blocks feature deploys). |
| **Checkout Latency (p99)** | 99th percentile end-to-end request duration. | $> 400\text{ ms}$ for 5 consecutive minutes. |
| **Drill MTTM** | Time from alert fire to `kubectl rollout undo` recovery. | $> 5\text{ minutes}$ (review ICS handoff speed). |

---

## 5. Compounding & Failure Modes

1. **Missing Dependency Budgets:** Setting a $99.90\%$ SLO on the API Gateway while Postgres only guarantees $99.5\%$ guarantees perpetual budget exhaustion.
2. **Alertmanager Route Blackholes:** A typo in `labels: tier: p1` causes `CapstoneSLOBurnRateFast` to fire silently in Prometheus without ever reaching PagerDuty.
3. **Unbounded Retries Across Services:** Gateway retrying Order Service 3x while Order Service retries DB 3x creates a $9\times$ amplification storm during partial outages.

---

## 6. Numbers Every Engineer Must Know

| Item | Typical | Implication |
| :--- | :--- | :--- |
| **99.9% Monthly Budget** | $43.2\text{ minutes}$ | Total 100%-outage equivalent allowed per 30 days. |
| **14.4x Burn Threshold** | $1.44\%$ error rate | Consumes $2\%$ of 30d budget in 1h; exhausts 100% in 50h. |
| **6.0x Burn Threshold** | $0.60\%$ error rate | Consumes $5\%$ of 30d budget in 6h; exhausts 100% in 120h. |
| **Dual-Window Reset Time** | $\le 5\text{ minutes}$ | Short 5m window clears `FIRING` state quickly after rollback. |
| **Drill Target MTTM** | $< 5\text{ minutes}$ | Proves IC/TL roles and rollback automation work under pressure. |

---

## 7. Complete Capstone Technical Manifests & Code

### 1. Multi-Burn-Rate `PrometheusRule` Manifest (`sre-alerts.yaml`)

```yaml
apiVersion: monitoring.coreos.com/v1
kind: PrometheusRule
metadata:
  name: capstone-slo-alerts
  namespace: monitoring
  labels:
    role: alert-rules
    prometheus: kps-prometheus
spec:
  groups:
    - name: capstone_slo_burn.rules
      rules:
        - record: job:api_error_rate:ratio5m
          expr: sum(rate(http_requests_total{status=~"5.."}[5m])) / sum(rate(http_requests_total[5m]))

        - record: job:api_error_rate:ratio1h
          expr: sum(rate(http_requests_total{status=~"5.."}[1h])) / sum(rate(http_requests_total[1h]))

        - record: job:api_error_rate:ratio30m
          expr: sum(rate(http_requests_total{status=~"5.."}[30m])) / sum(rate(http_requests_total[30m]))

        - record: job:api_error_rate:ratio6h
          expr: sum(rate(http_requests_total{status=~"5.."}[6h])) / sum(rate(http_requests_total[6h]))

        # P1 Critical: 14.4x Burn Rate (2% of 99.9% budget in 1 hour)
        - alert: CapstoneSLOBurnRateFast
          expr: |
            (job:api_error_rate:ratio1h > (14.4 * 0.001))
            and
            (job:api_error_rate:ratio5m > (14.4 * 0.001))
          for: 1m
          labels:
            severity: page
            team: platform-sre
            tier: p1
          annotations:
            summary: "P1: Rapid SLO Error Budget Burn Rate Detected (14.4x)"
            description: "Burning monthly budget at >=14.4x. Current 5m error rate: {{ $value | humanizePercentage }}."
            runbook_url: "https://wiki.internal/ops/runbooks/slo-burn-rate"

        # P2 High: 6.0x Burn Rate (5% of 99.9% budget in 6 hours)
        - alert: CapstoneSLOBurnRateMedium
          expr: |
            (job:api_error_rate:ratio6h > (6.0 * 0.001))
            and
            (job:api_error_rate:ratio30m > (6.0 * 0.001))
          for: 5m
          labels:
            severity: ticket
            team: platform-sre
            tier: p2
          annotations:
            summary: "P2: Elevated SLO Error Budget Burn Rate (6.0x)"
```

### 2. Automated Chaos Traffic Generator (`chaos_drill.sh`)

```bash
#!/bin/bash
# Simulates background traffic and injects a 10% failure surge to trigger 14.4x burn rate
TARGET_URL="http://localhost:8080/api/checkout"
echo "Starting baseline traffic simulation..."

for i in {1..120}; do
  if [ $((i % 10)) -eq 0 ]; then
    curl -s -X POST "${TARGET_URL}?simulate_error=true" > /dev/null &
  else
    curl -s -X POST "${TARGET_URL}" > /dev/null &
  fi
  sleep 0.2
done

wait
echo "Chaos injection completed. Check Prometheus alerting state."
```

---

## 8. Hierarchical Budgets & Design Rules

| Slice | Rule | Control |
| :--- | :--- | :--- |
| **SLO Design** | Composite path SLO $\le \prod \text{Dependency SLOs}$. | Require dependency budget sign-off in architecture reviews. |
| **Alerting** | Every page uses dual-window MWMBR (`long AND short`). | CI linter rejects single-window static `error_rate > X` pages. |
| **Release Gate** | Remaining 30d budget $\le 0\%$ freezes feature deploys. | `verify_budget` runs as mandatory GitHub Actions status check. |
| **Drill Cadence** | Live chaos + ICS drill executed at least once per quarter. | Track drill MTTM $< 5\text{m}$ and publish blameless PM. |

---

## 9. Top Mitigations

1. **Dual-Window Burn-Rate Alerts:** Eliminate both false-positive blips and slow post-rollback alert resets.
2. **Automated CI/CD Budget Gate:** Enforce feature freezes objectively in code rather than through heated Slack debates.
3. **Pre-Built Rollback Runbooks:** Link `kubectl rollout undo` directly inside Alertmanager's `runbook_url` annotation.
4. **Strict Migration Exit Codes:** Fail deployments immediately if any schema/index migration exits non-zero.
5. **Quarterly GameDays:** Run `chaos_drill.sh` on staging/prod-canary to keep ICS muscle memory sharp.
6. **Dependency Circuit Breakers:** Bound downstream timeouts ($500\text{ ms}$) and cap retries ($\le 1$ with jitter).

---

## 10. Production War Story: The Live Outage Drill (`DRILL-9901`)

```
INCIDENT DRILL SUMMARY: DRILL-9901
SEVERITY: SEV-1 (Simulated Production Outage)
SCENARIO: An unvetted release injects an unindexed database query, causing p99 latency to spike to 4.2 seconds and error rate to hit 8.5%.
OBJECTIVE: Detect via multi-burn-rate alert, establish Incident Command, mitigate within 5 minutes, and publish blameless post-mortem.
```

### Drill Execution Timeline

**Phase 1: Chaos Injection & Burn-Rate Page**

```mermaid
sequenceDiagram
    autonumber
    actor Chaos as Chaos Injector
    participant GW as API Gateway
    participant Prom as Prometheus & AM

    Chaos->>GW: Inject ?simulate_error=true
    GW-->>Chaos: HTTP 500 (8.5% failure rate)
    Note over Prom: 1h & 5m burn rates at 85x (> 14.4x)
    Prom->>Prom: Fire CapstoneSLOBurnRateFast -> Page IC
```

**Phase 2: ICS Triage, Rollback & Resolution**

```mermaid
sequenceDiagram
    autonumber
    actor IC as Incident Cmdr
    actor TL as Tech Lead
    participant GW as API Gateway

    IC->>TL: Declare SEV-1; what changed?
    TL-->>IC: Revision 43 deployed 4m ago
    IC->>TL: Roll back to Revision 42
    TL->>GW: kubectl rollout undo deployment/api-gateway
    Note over GW: 5m error rate 0.0% -> resolved in 4m12s
```

### Official Capstone Post-Mortem Template (`DRILL-9901`)

```markdown
# Incident Retrospective: [DRILL-9901] Checkout Latency & 500 Surge

| Metric | Record |
| :--- | :--- |
| **Date & Time** | 2026-11-10 15:00 UTC |
| **Severity** | SEV-1 (Simulated Drill) |
| **Incident Commander** | @oncall-sre |
| **Technical Lead** | @backend-lead |
| **Communications Lead** | @comms-lead |
| **MTTD / MTTM** | 1m 15s / 3m 20s |

### 1. Executive Summary
During our scheduled Q4 reliability drill, v1.2.0 was deployed to `api-gateway`, triggering
downstream database lock timeouts (8.5% error rate). `CapstoneSLOBurnRateFast` fired in 75s.
The IC coordinated an immediate rollback to v1.1.9, restoring 100% SLO compliance in <4 minutes.

### 2. 5 Whys Root-Cause Analysis
1. *Why did checkouts fail?* API Gateway returned HTTP 500 on checkout endpoints.
2. *Why HTTP 500?* Calls to Order Service exceeded the 500ms client timeout.
3. *Why >500ms?* Order Service DB query executed a full table scan without an index.
4. *Why was the index missing?* Migration script failed silently during deployment.
5. *Why did it fail silently?* Migration runner ignored non-zero exit codes in non-interactive mode.

### 3. Action Items
| Action Item | Type | Owner | Ticket | Priority |
| :--- | :--- | :--- | :--- | :--- |
| Enforce strict exit code validation in migration runner | Preventative | @backend-lead | JIRA-901 | P0 |
| Add automated canary analysis with ArgoCD Rollouts | Mitigative | @platform-sre | JIRA-902 | P1 |
| Create Grafana panel tracking migration status | Detective | @dba-team | JIRA-903 | P2 |
```

---

## 11. Multi-Language Production Code: Error Budget CI/CD Deployment Gate

Use these production-grade CI/CD gate scripts to query Prometheus for the rolling 30-day error budget and automatically block feature deployments when budget $\le 0\%$.

````carousel
```python
#!/usr/bin/env python3
import sys
import urllib.parse
import urllib.request
import json

PROMETHEUS_URL = "http://localhost:9090"
SLO_TARGET = 0.999  # 99.90% Availability
SERVICE_NAME = "api-gateway"


def check_budget() -> bool:
    promql = (
        f'(1 - (sum(rate(http_requests_total{{service="{SERVICE_NAME}",status=~"5.."}}[30d])) '
        f'/ sum(rate(http_requests_total{{service="{SERVICE_NAME}"}}[30d])))) '
        f'/ (1 - {SLO_TARGET}) * 100'
    )
    query = urllib.parse.urlencode({"query": promql})
    try:
        with urllib.request.urlopen(f"{PROMETHEUS_URL}/api/v1/query?{query}", timeout=5) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        data = payload.get("data", {}).get("result", [])
        if not data:
            print(f"[{SERVICE_NAME}] No 30d failure data found. Budget remaining: 100.0%")
            return True

        budget_pct = float(data[0]["value"][1])
        print(f"[{SERVICE_NAME}] Rolling 30-Day Error Budget Remaining: {budget_pct:.2f}%")
        if budget_pct <= 0.0:
            print("CI/CD BLOCKED: 30-day error budget EXHAUSTED. Feature freeze active!", file=sys.stderr)
            return False
        print("CI/CD APPROVED: Error budget healthy.")
        return True
    except Exception as exc:
        print(f"Failed to query Prometheus: {exc}", file=sys.stderr)
        return False


if __name__ == "__main__":
    sys.exit(0 if check_budget() else 1)
```

<!-- slide -->

```go
package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"time"
)

type promResp struct {
	Data struct {
		Result []struct {
			Value [2]any `json:"value"`
		} `json:"result"`
	} `json:"data"`
}

func main() {
	promQL := `(1 - (sum(rate(http_requests_total{service="api-gateway",status=~"5.."}[30d])) / sum(rate(http_requests_total{service="api-gateway"}[30d])))) / 0.001 * 100`
	endpoint := "http://localhost:9090/api/v1/query?query=" + url.QueryEscape(promQL)

	client := &http.Client{Timeout: 5 * time.Second}
	resp, err := client.Get(endpoint)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Prometheus query failed: %v\n", err)
		os.Exit(1)
	}
	defer resp.Body.Close()

	var parsed promResp
	if err := json.NewDecoder(resp.Body).Decode(&parsed); err != nil || len(parsed.Data.Result) == 0 {
		fmt.Println("No 30d failure data; budget assumed 100.0%")
		return
	}
	budget, _ := strconv.ParseFloat(fmt.Sprintf("%v", parsed.Data.Result[0].Value[1]), 64)
	fmt.Printf("Remaining 30d Error Budget: %.2f%%\n", budget)
	if budget <= 0 {
		fmt.Fprintln(os.Stderr, "CI/CD BLOCKED: Error budget exhausted!")
		os.Exit(1)
	}
}
```

<!-- slide -->

```typescript
const PROMETHEUS_URL = process.env.PROMETHEUS_URL ?? 'http://localhost:9090';
const SLO_TARGET = 0.999;

export async function verifyErrorBudgetGate(service: string): Promise<boolean> {
  const promql = `(1 - (sum(rate(http_requests_total{service="${service}",status=~"5.."}[30d])) / sum(rate(http_requests_total{service="${service}"}[30d])))) / (1 - ${SLO_TARGET}) * 100`;
  const url = `${PROMETHEUS_URL}/api/v1/query?query=${encodeURIComponent(promql)}`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Prometheus HTTP ${res.status}`);

  const body = (await res.json()) as { data?: { result?: Array<{ value: [number, string] }> } };
  const result = body.data?.result ?? [];
  if (result.length === 0) {
    console.log(`[${service}] No 30d errors recorded. Budget: 100.0%`);
    return true;
  }

  const remainingPct = Number(result[0].value[1]);
  console.log(`[${service}] 30d Error Budget Remaining: ${remainingPct.toFixed(2)}%`);
  if (remainingPct <= 0) {
    console.error(`CI/CD BLOCKED: Error budget exhausted (${remainingPct.toFixed(2)}%).`);
    return false;
  }
  return true;
}
```

<!-- slide -->

```csharp
using System;
using System.Net.Http;
using System.Text.Json;
using System.Threading.Tasks;

public static class ErrorBudgetGate
{
    public static async Task<int> Main()
    {
        const double slo = 0.999;
        string promql = $"(1 - (sum(rate(http_requests_total{{service=\"api-gateway\",status=~\"5..\"}}[30d])) / sum(rate(http_requests_total{{service=\"api-gateway\"}}[30d])))) / {1.0 - slo} * 100";
        string url = $"http://localhost:9090/api/v1/query?query={Uri.EscapeDataString(promql)}";

        using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(5) };
        string json = await http.GetStringAsync(url);
        using var doc = JsonDocument.Parse(json);
        var results = doc.RootElement.GetProperty("data").GetProperty("result");

        if (results.GetArrayLength() == 0)
        {
            Console.WriteLine("No 30d failure data. Budget: 100.0%");
            return 0;
        }

        double remaining = double.Parse(results[0].GetProperty("value")[1].GetString()!);
        Console.WriteLine($"30d Error Budget Remaining: {remaining:F2}%");
        return remaining <= 0.0 ? 1 : 0;
    }
}
```
````

---

## 12. Hands-On CLI Workflows: Step-by-Step Capstone Runbook

Follow this runbook to execute the capstone drill on your local `kind` cluster:

```bash
# Step 1: Apply Multi-Burn-Rate PrometheusRule and verify INACTIVE state
kubectl apply -f sre-alerts.yaml
curl -s http://localhost:9090/api/v1/rules | grep -A 2 "CapstoneSLOBurnRateFast"

# Step 2: Run the Chaos Simulation to inject an 8.5%-10% failure surge
chmod +x chaos_drill.sh
./chaos_drill.sh

# Step 3: Observe Alert Transition (Inactive -> Pending -> Firing within 60-90s)
curl -s http://localhost:9090/api/v1/alerts | jq '.data.alerts[] | {alertname: .labels.alertname, state: .state}'

# Step 4: Execute Emergency Rollback as TL under IC approval
kubectl rollout undo deployment/api-gateway -n production
kubectl rollout status deployment/api-gateway -n production --timeout=60s

# Step 5: Verify 5m error rate drops to 0 and alert auto-resolves
curl -s http://localhost:9090/api/v1/alerts | jq '.data.alerts'
```

---

## 13. Common Mistakes to Avoid

1. **Static Percentage Alerting:** Paging on `error_rate > 1%` without normalizing to the service's SLO budget.
2. **Single-Window Burn Alerts:** Causing 50-minute phantom pages after rollback or noisy 2-second blip pages.
3. **Unenforced Error Budgets:** Calculating error budget on a dashboard while never actually gating risky deploys.
4. **Skipping the Chaos Drill:** Assuming `PrometheusRule` labels match Alertmanager without testing live firing.
5. **IC Debugging Logs:** Letting the Incident Commander read stack traces instead of commanding the rollback.
6. **Ignoring Composite Math:** Promising $99.95\%$ SLO when sitting in series with a $99.9\%$ database.
7. **Closing Drills Without Tickets:** Ending the capstone drill without filing P0/P1 post-mortem Jira tickets.

---

## 14. Key Terms Glossary

| Key Term | Definition |
| :--- | :--- |
| **SLI (Service Level Indicator)** | Quantitative measure of service behavior (e.g., ratio of HTTP 2xx/3xx/4xx to total requests). |
| **SLO (Service Level Objective)** | Target reliability threshold for an SLI over a rolling window (e.g., $99.9\%$ over 30 days). |
| **Error Budget** | $1 - \text{SLO}$; the allowable unreliability before feature velocity must yield to reliability work. |
| **Burn Rate** | Rate at which error budget is consumed relative to a steady 30-day pace ($1\times$ = exact budget). |
| **MWMBR** | Multi-Window Multi-Burn-Rate alerting pairing long and short windows (`1h AND 5m`). |
| **Error Budget Gate** | Automated CI/CD check blocking feature deployments when remaining budget $\le 0\%$. |
| **Composite Availability** | Product of serial dependency availabilities ($A_{\text{total}} = \prod A_i$). |
| **Chaos Injection** | Controlled fault injection verifying alerts, ICS roles, and recovery automation. |
| **GameDay** | Scheduled reliability drill practicing real-world outage response as a team. |
| **Operational Loop** | Closed cycle: Measure SLI $\to$ Track Budget $\to$ Alert Burn $\to$ ICS Mitigate $\to$ Blameless PM. |

---

## 15. System Design Interview Questions & Answers

### Basic Conceptual Questions

<details>
<summary><strong>Q1: Why did we alert on a 14.4x burn rate instead of a simple "error rate > 1%" threshold? [BASIC]</strong></summary>

A static `> 1%` threshold ignores the service's SLO. On a $99.0\%$ SLO service, $1.1\%$ is nearly normal; on a $99.99\%$ SLO service, $0.8\%$ is a catastrophic $80\times$ burn that destroys the monthly budget in 5 hours while a `> 1%` alert stays silent. Burn-rate alerting normalizes directly to $(1 - \text{SLO})$.
</details>

<details>
<summary><strong>Q2: What does a 14.4x burn rate mean mathematically for a 30-day 99.9% SLO? [BASIC]</strong></summary>

A $1\times$ burn rate consumes $100\%$ of the budget in 30 days ($720\text{h}$). A $14.4\times$ burn rate consumes $\frac{14.4}{720} = 2\%$ of the entire monthly budget in just **1 hour** (and $100\%$ in 50 hours), justifying an immediate P1 page.
</details>

<details>
<summary><strong>Q3: During the drill, why did the Incident Commander refuse to inspect application logs? [BASIC]</strong></summary>

The IC maintains global situational awareness, tracks the clock, and approves reversible mitigations. Digging into logs induces tunnel vision. The IC delegates diagnostics to the Tech Lead and focuses on executing the rollback.
</details>

<details>
<summary><strong>Q4: What prevents a team from ignoring post-mortem action items after the drill? [BASIC]</strong></summary>

1. Every action item has a named owner and formal Jira ticket (`JIRA-901`).
2. SRE policy mandates P0/P1 PM items preempt feature work in the next sprint.
3. Unresolved overdue P0 items tighten CI/CD error-budget release gates.
</details>

### Scenario-Based Architecture Questions

<details>
<summary><strong>Q5: Your CI/CD Error Budget Gate blocks a critical security hotfix because remaining budget is -5%. What do you do? [SCENARIO]</strong></summary>

Error budget gates block **feature velocity**, never security or reliability fixes! Provide an explicit `EMERGENCY_OVERRIDE` / `reliability-or-security-fix` PR label audited by the SRE/Security Lead so critical patches ship immediately while feature merges remain frozen.
</details>

<details>
<summary><strong>Q6: You run `chaos_drill.sh` and error rate hits 10%, but PagerDuty never rings. How do you debug? [SCENARIO]</strong></summary>

Check the pipeline in order: (1) `/metrics` endpoint scraped by Prometheus (`up == 1`), (2) `PrometheusRule` label selector matches Prometheus `ruleSelector`, (3) Prometheus `/api/v1/alerts` shows `firing`, (4) Alertmanager `/api/v2/alerts` route matches `tier: p1` to PagerDuty receiver.
</details>

<details>
<summary><strong>Q7: Your API Gateway has a 99.95% SLO, Order Service 99.95%, and Postgres 99.95%. Can you promise 99.95% to customers? [SCENARIO]</strong></summary>

No. In series, $0.9995^3 = 99.85\%$. You must either lower the customer SLO to $\le 99.85\%$ or harden each component (e.g., caching, graceful degradation, read replicas) to $\ge 99.985\%$.
</details>

<details>
<summary><strong>Q8: After rolling back v1.2.0, why did `CapstoneSLOBurnRateFast` clear in under 5 minutes instead of staying firing for an hour? [SCENARIO]</strong></summary>

Because of the **AND** condition with the short 5-minute window (`ratio1h > threshold AND ratio5m > threshold`). As soon as the 5-minute error rate drops below $1.44\%$, the alert auto-resolves cleanly even though the 1-hour average is still decaying.
</details>

### Advanced & Tricky Interview Questions

<details>
<summary><strong>Q9: How do you handle low-traffic endpoints (e.g., 5 requests/hour) where 1 failed health-check looks like a 20% error rate? [TRICKY]</strong></summary>

Low-QPS endpoints break pure ratio burn-rate alerts. Mitigate with: (1) synthetic blackbox probers generating steady baseline traffic, (2) a minimum request-volume guard (`sum(rate(http_requests_total[5m])) > 0.5`), or (3) aggregating SLIs at the service tier rather than per-route.
</details>

<details>
<summary><strong>Q10: If an error budget hits 0% on Day 5 of the month, are feature teams frozen for 25 days? [TRICKY]</strong></summary>

Rolling 30-day windows naturally recover as Day 5's outage ages out, OR teams can earn back velocity by shipping P0 reliability/preventative fixes from the post-mortem. Never leave a team frozen for 25 days if they've already fixed the root cause—or you incentivize gaming the metrics.
</details>

<details>
<summary><strong>Q11: Why should HTTP 4xx client errors (like 400 Bad Request or 404) usually be excluded from Availability SLI numerators? [TRICKY]</strong></summary>

A 4xx caused by a client sending malformed JSON or invalid auth tokens is not a server reliability failure; counting them in error budget burns triggers false pages whenever a third-party scraper hits 404s. Only server faults (`5xx` or gateway timeouts) belong in availability error counts.
</details>

<details>
<summary><strong>Q12: How do you prove to leadership that an Error Budget Gate improves rather than slows down long-term delivery? [TRICKY]</strong></summary>

Track **DORA metrics** alongside Error Budget compliance: teams with automated budget gates and fast rollbacks achieve higher **Deployment Frequency** and lower **Change Failure Rate**, because engineers ship smaller, safer PRs instead of firefighting multi-day outages.
</details>

---

> [!cheatsheet] Capstone SRE Operational Loop — Master Cheat Sheet
> ### 1. The 6-Step Closed Loop
> - **Measure:** SLIs (`Availability 99.90%`, `p99 <= 400ms`) via PromQL recording rules
> - **Gate:** CI/CD checks 30d Error Budget `> 0%` before feature deploys (exempt `rollback`/`cve`)
> - **Alert:** Dual-window MWMBR (`14.4x` `1h AND 5m` P1; `6x` `6h AND 30m` P2)
> - **Command:** ICS (IC never types, TL mitigates `< 5m`, CL shields execs)
> - **Learn:** Blameless 5 Whys + Preventative, Detective, and Mitigative Jira tickets
> - **Automate:** Cap Toil `<= 50%`; size `N+1`/`N+2` headroom (`<= 75%` CPU)
>
> ### 2. Key Capstone Math
> - `Burn Rate B = e_actual / (1 - SLO)` | `14.4x * 1h / 720h = 2% budget/hr`
> - `Composite Availability A_total = A_gw * A_order * A_db`
>
> ### 3. Capstone Verification Checklist
> - [ ] `PrometheusRule` fires within 2m of chaos injection and clears within 5m of rollback
> - [ ] CI/CD Error Budget Gate exits non-zero when remaining budget `<= 0%`
> - [ ] `DRILL-9901` rollback completed in `< 5 minutes` under ICS roles
> - [ ] Blameless post-mortem published with assigned Preventative, Detective, and Mitigative tickets

---

## Interview questions

> [!interview]
> **You run `chaos_drill.sh` and error rate hits 10%, but PagerDuty never rings. How do you debug the pipeline?**  
> Trace the telemetry chain in order: (1) confirm `/metrics` is scraped (`up == 1`), (2) verify `PrometheusRule` labels match Prometheus `ruleSelector`, (3) check Prometheus `/api/v1/alerts` for `firing` state, and (4) inspect Alertmanager `/api/v2/alerts` routing for `tier: p1`.

> [!interview]
> **After rolling back `v1.2.0`, why did `CapstoneSLOBurnRateFast` clear in under 5 minutes instead of firing for an hour?**  
> Because of the `AND` condition with the 5-minute short window (`ratio1h > threshold AND ratio5m > threshold`). As soon as the 5-minute error rate drops below `1.44%`, the alert auto-resolves even while the 1-hour average decays.

> [!interview]
> **How do you prove to leadership that an Error Budget Gate improves rather than slows down long-term delivery?**  
> Track DORA metrics alongside Error Budget compliance: teams with automated budget gates and fast rollbacks achieve higher Deployment Frequency and lower Change Failure Rate because they ship smaller, safer PRs instead of firefighting multi-day outages.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question SRE Capstone Project Quiz](/practice/quiz/learn-sre-08-capstone-project/).

<details>
<summary><strong>1. If API Gateway (`99.95%`), Order Service (`99.95%`), and PostgreSQL (`99.99%`) sit in series, what is the composite availability?</strong></summary>

`0.9995 * 0.9995 * 0.9999 = 99.89%` (missing a `99.90%` SLO).
</details>

<details>
<summary><strong>2. During `DRILL-9901`, an 8.5% error rate against a 99.9% SLO produces what burn rate?</strong></summary>

`0.085 / 0.001 = 85.0x` burn rate (exhausting a 30-day budget in `8.47` hours).
</details>

<details>
<summary><strong>3. What must happen when the CI/CD Error Budget Gate sees remaining budget `<= 0%` during an active security CVE?</strong></summary>

Allow the deploy via an explicit audited `EMERGENCY_OVERRIDE` / `cve` bypass while keeping feature merges frozen.
</details>

<details>
<summary><strong>4. Why should HTTP `4xx` client errors (like `400` or `404`) be excluded from Availability SLI error counts?</strong></summary>

Client-caused `4xx` responses are not server reliability faults; counting them lets bot scans trigger false burn-rate pages.
</details>

<details>
<summary><strong>5. How do you handle low-QPS endpoints (e.g., 5 requests/hour) where 1 failed request looks like a 20% error rate?</strong></summary>

Add synthetic blackbox probers for baseline traffic, add a minimum-RPS guard (`> 0.5 RPS`), or aggregate SLIs at the service tier.
</details>

<details>
<summary><strong>6. What prevents a team from ignoring post-mortem action items after completing a chaos drill?</strong></summary>

Requiring a named owner and Jira ID for every item, prioritizing P0/P1 items ahead of feature work in the next sprint, and tightening CI/CD gates on overdue P0s.
</details>

---

## Summary

- **End-to-end SRE is a closed control loop:** SLIs/SLOs, CI/CD budget gates, MWMBR alerts, ICS drills, blameless post-mortems, and toil automation reinforce each other.
- **Verify composite math:** Serial dependencies multiply (`A_gw * A_order * A_db`), requiring tighter per-component SLOs or redundancy.
- **Test before 3 AM:** Chaos drills prove alerts fire within 2 minutes, ICS rolls back in `< 5 minutes`, and dual-window rules auto-resolve in `< 5 minutes`.
- **Turn every drill into code:** Ship Preventative, Detective, and Mitigative tickets plus dynamic storage/HPA automation.

---

## Further Reading & Sources

- *The Site Reliability Workbook* (Beyer et al., O'Reilly) — Chapter 5: Alerting on SLOs & Chapter 2: Implementing SLOs
- *Site Reliability Engineering* (Beyer et al., O'Reilly) — Chapters 3, 4, 14, 15
- Sloth / Pyrra Open-Source SLO Generators — [sloth.dev](https://sloth.dev/)
- Google SRE Workbook Online — [sre.google/workbook/alerting-on-slos](https://sre.google/workbook/alerting-on-slos/)

---

## Track Complete: Observability & DevOps Mastery

Congratulations! You have completed the entire **Observability & DevOps** track:
- **Docker**: Containerization, multi-stage builds, and rootless security.
- **Kubernetes**: Pods, Deployments, Services, Ingress, and Autoscaling.
- **CI/CD & GitOps**: GitHub Actions, ArgoCD, and progressive canary delivery.
- **Observability Deep Dive**: Prometheus, PromQL, Grafana, Loki, OpenTelemetry, and Alertmanager.
- **SRE Practices**: SLIs, SLOs, Error Budgets, Multi-Burn-Rate alerting, Incident Command, Blameless Post-Mortems, and Toil Reduction.
