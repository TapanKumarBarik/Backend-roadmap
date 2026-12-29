# Error Budgets and Release Policies

<!-- hero: hld -->
**Track 20: SRE Practices · Lesson 3 of 9** · Prerequisites: [01-slis-and-slos](../01-slis-and-slos/README.md)

> [!sixty]
> 1. **An Error Budget is $100\% - \text{SLO}$—a spendable currency, not a goal to hit zero.** Finishing a quarter with 100% budget unspent means you shipped too slowly and over-engineered stability.
> 2. **Always evaluate over a rolling 30-day window.** Calendar-month resets cause "First-of-the-Month Deploy Stampedes"; rolling windows recover smoothly day by day.
> 3. **Enforce Error Budget Policies in CI/CD, not Google Docs.** Advisory policies get overridden before big launches; automated gates freeze feature PRs when `budget <= 0%`.
> 4. **Always exempt `rollback` and `cve` deploys from freezes.** Blocking all deploys blindly during an active outage prevents engineers from rolling back the broken release.
> 5. **Precompute 30-day budget metrics with Prometheus Recording Rules.** Querying 30 days of raw counters on every CI/CD check overloads Prometheus; recording rules answer in milliseconds.

> [!TIP]
> **The Golden Rule of Error Budgets:**
> **An unspent error budget at the end of a quarter is a waste of engineering opportunity.** If your system achieves 99.99% availability against a 99.90% SLO, you did not win—you left 90% of your innovation budget unspent, meaning you shipped features too cautiously and built unnecessary architectural safeguards. Spend your budget intentionally on rapid iteration, architectural experiments, and fault-injection testing.

## Roadmap

Without an enforceable Error Budget Policy, SLOs become passive dashboard decorations that teams ignore whenever a launch deadline looms. Turning reliability into an automated CI/CD release gate aligns Product and SRE around the exact same math.

After this lecture you will be able to:
- Compute request-based and time-based error budgets and remaining budget percentages over a rolling 30-day window.
- Design a multi-tier Error Budget Policy state machine (Green, Yellow, Orange, Red) with explicit CVE and rollback exemptions.
- Size canary deployments so a single bad release cannot exhaust a month's error budget.
- Precompute 30-day budget telemetry with Prometheus Recording Rules and wire it into an automated CI/CD release gate.

> [!key]
> Enforce a rolling 30-day Error Budget Policy directly in CI/CD—blocking feature merges when `budget <= 0%` while always permitting emergency rollbacks and P0 CVE patches.

<!-- play: learn-obs-budget-lab -->

---

## 1. What an Error Budget Is, and What It Isn't

An **Error Budget** is the exact quantitative allowance of unreliability over a rolling evaluation window (typically 28 or 30 days). It converts reliability from a vague moral virtue ("never break prod") into a shared, finite engineering resource.

An Error Budget is **not** a "target to minimize to zero," nor is it an advisory guideline that executives can casually override when a deadline looms. Without a pre-signed, enforceable **Error Budget Policy**, an error budget is just a vanity metric on a Grafana dashboard.

| Term | Precise Meaning | Concrete Example |
| :--- | :--- | :--- |
| **Error Budget** | Total allowable failure margin ($100\% - \text{SLO}$) over a rolling compliance window. | `99.90%` SLO over 30 days = `0.10%` budget = 43.2 minutes or 10,000 failed requests per 10M. |
| **Error Budget Policy** | A pre-agreed contract between Product, Dev, and SRE defining deterministic actions as budget depletes. | At $\le 0\%$ remaining, all feature deploys pause; 100% of sprint capacity shifts to reliability. |
| **Rolling Window** | A continuous sliding evaluation period (e.g., `[30d]`) where old outages gradually age out daily. | An outage on Day 1 ages out on Day 31, smoothly restoring budget without a cliff reset. |
| **Feature Freeze** | A temporary halt on non-reliability deployments triggered when the error budget reaches $\le 0\%$. | CI/CD pipeline automatically blocks feature PR merges until budget recovers above `0%`. |
| **CVE Exception** | A mandatory policy carve-out allowing emergency security patches to deploy even during a freeze. | Deploying a critical OpenSSL/RCE hotfix when the availability budget is `-12%`. |

### Why It Matters

1. **Aligns Product and SRE Incentives:** Product wants maximum feature velocity; SRE wants system stability. Both teams co-own the same error budget—if reliability drops, Product's own launch velocity slows down automatically.
2. **Encourages Calculated Risk:** Instead of 4-week manual QA cycles, teams can ship daily behind feature flags and automated canaries because they know exactly how much failure margin they can afford.
3. **Prevents "First-of-the-Month Deploy Stampedes":** Continuous rolling 30-day windows eliminate the artificial cliff of calendar-month resets.

---

## 2. Anatomy: Error Budget Dynamics & The Rolling Window

**Step 1: Error Budget Calculation**

```mermaid
flowchart TD
    TotalRequests["Total Valid Requests:\n10,000,000"]
    SLO["99.90% SLO Target:\n9,990,000 Must Succeed"]
    Budget["Error Budget 0.10%:\n10,000 Allowed Failures"]

    TotalRequests --> SLO
    TotalRequests --> Budget
```

**Step 2: Spending Innovation Currency**

```mermaid
flowchart LR
    Budget["Error Budget\n(10,000 Failures)"]
    SpendA["Deploy Risky\nFeature Refactor"]
    SpendB["Execute Chaos\nEngineering in Prod"]
    SpendC["Migrate Database\nSchemas Live"]

    Budget --> SpendA
    Budget --> SpendB
    Budget --> SpendC
```

### The Rolling 30-Day Window vs. Calendar Month Cliff

| Window Model | Behavior After Day-5 Outage | Behavioral Incentive | SRE Verdict |
| :--- | :--- | :--- | :--- |
| **Calendar Month** | Frozen for 25 days; sudden 100% reset on the 1st of next month. | "First-of-the-Month Stampede" where teams dump weeks of risky code simultaneously. | **Anti-Pattern** |
| **Rolling 30-Day** | Budget recovers smoothly each day as the Day-5 outage slides past Day 35. | Continuous, disciplined deployment cadence and steady reliability investment. | **Gold Standard** |

> [!WARNING]
> **The #1 Trap: Advisory-Only Error Budget Policies**
> If an Error Budget Policy exists only in a Google Doc and relies on "gentlemen's agreements," it will be overridden the moment a high-stakes commercial launch (like Black Friday) approaches. Enforce the freeze programmatically in your CI/CD deployment pipeline, requiring joint cryptographic sign-off from CTO + CPO for any emergency override.

> [!model]
> Think of an Error Budget as **a rolling 30-day checking account for risk**: every healthy deploy or chaos test spends a small amount, a bad deploy writes a big check, and when the balance hits zero the ATM (CI/CD) freezes feature withdrawals until older charges age out of the 30-day window.

> [!pitfall]
> **Blocking *all* deployments in CI/CD when the error budget hits `<= 0%`.** If your pipeline blocks `rollback` and `cve` deploys alongside `feature` deploys, you trap the on-call engineer from rolling back the very release that is actively draining the budget.

---

## 3. Mathematical Model: Budget Capacity, Burn, and Time-to-Recovery

### 1. Request-Based and Time-Based Error Budget

$$\text{EB}_{\text{req}} = N_{\text{total}} \times (1 - \text{SLO}), \qquad \text{EB}_{\text{time}} = W_{\text{minutes}} \times (1 - \text{SLO})$$

### 2. Remaining Error Budget Percentage

$$\text{Budget Remaining (\%)} = \left( \frac{\text{SLI}_{\text{actual}} - \text{SLO}}{1 - \text{SLO}} \right) \times 100\% = \left( 1 - \frac{E_{\text{actual}}}{E_{\text{allowed}}} \right) \times 100\%$$

### 3. Rolling Window Recovery Time

If an incident burns $E_{\text{incident}}$ errors at $t = 0$ and baseline steady-state error rate is $r_{\text{base}} < (1 - \text{SLO})$, the budget remains negative until the incident window ($W = 30\text{d}$) slides past $t = 0$, or until sufficient good traffic dilutes the ratio.

### Worked Numerical Example

Suppose `checkout-service` serves **10,000,000 valid requests** over 30 days with a **99.90% SLO** ($\text{SLO} = 0.999$):
1. **Total Allowed Failures:**
   $$\text{EB}_{\text{req}} = 10,000,000 \times (1 - 0.999) = 10,000 \text{ failed requests}$$
2. **Time-Based Equivalent:**
   $$\text{EB}_{\text{time}} = (30 \times 24 \times 60) \times 0.001 = 43,200 \times 0.001 = 43.2 \text{ minutes}$$
3. **After Two Bad Deploys:**
   - Deploy A causes `3,500` HTTP 500s.
   - Deploy B causes `4,500` HTTP 500s.
   - Total actual errors $E_{\text{actual}} = 8,000$.
   - Remaining Budget:
     $$\text{Budget Remaining (\%)} = \left(1 - \frac{8,000}{10,000}\right) \times 100\% = 20.0\% \quad (2,000 \text{ errors left})$$
   - The service transitions to **Orange (Critical)** state: non-essential refactoring pauses and extended 1-hour canary verification activates.

---

## 4. Metrics & Percentiles

| Metric | Meaning | Policy / Alert Trigger |
| :--- | :--- | :--- |
| **Error Budget Remaining (%)** | `(SLI - SLO) / (1 - SLO) * 100` over rolling 30d. | `< 20%` (Orange gate); `<= 0%` (Red feature freeze). |
| **Unplanned vs. Planned Burn** | Fraction of budget spent on incidents vs. planned chaos/releases. | Unplanned $> 70\%$ signals fragile architecture or weak CI tests. |
| **Budget Recovery Velocity** | Daily rate at which rolling 30d budget rebounds after an outage. | Tracked in weekly SRE review to forecast freeze lift date. |
| **Deploy Rollback Budget Cost** | Average number of failed requests incurred per bad release. | Cap at $< 5\%$ of monthly budget per deploy via 1% canaries. |
| **Override Frequency** | Number of times leadership bypasses a Red feature freeze per quarter. | $> 1/\text{quarter}$ indicates broken organizational governance. |

### Worked Example: Budgeting for Canary Releases

If a team deploys **20 times per month** and wants to reserve **50% of its 10,000-error monthly budget** for unplanned outages, then all 20 deployments combined can spend at most `5,000` errors (`250` errors per deploy). With a 1% canary receiving `2.3` requests/sec (`10M / 30d * 0.01`), an automated canary that aborts within 2 minutes of a 100% failure spike burns only `2.3 * 120 = 276` errors—fitting cleanly inside the per-deploy budget!

---

## 5. Compounding & Failure Modes

When an organization ignores budget depletion or uses calendar resets, failure modes compound across sprints:

| Budget State | Remaining Margin | Development Action | Release Gate |
| :--- | :--- | :--- | :--- |
| **Healthy (Green)** | $50\% - 100\%$ | Unrestricted velocity; run Chaos Engineering drills and risky refactors. | Standard automated CI/CD test + 10m canary. |
| **Caution (Yellow)** | $20\% - 50\%$ | Extend canary soak time from 10m to 60m; audit recent latency regressions. | Automated canary + peer review of DB migrations. |
| **Critical (Orange)** | $1\% - 20\%$ | Pause feature launches; prioritize reliability backlog and circuit breakers. | Tech Lead explicit sign-off required per deploy. |
| **Exhausted (Red)** | $\le 0\%$ | **Mandatory Feature Freeze.** 100% sprint capacity on reliability & rollbacks. | **Blocked in CI/CD.** Only P0 CVE security fixes allowed. |

---

## 6. Numbers Every Engineer Must Know

| Item | Typical Value | Implication |
| :--- | :--- | :--- |
| **Standard Evaluation Window** | 28 or 30 days (rolling) | Matches 4-week billing/sprint cycles without calendar-month cliff resets. |
| **Recording Rule Interval** | 1m – 5m | Precomputing `[30d]` ratios avoids expensive ad-hoc PromQL scans in CI gates. |
| **Single Bad Canary Cost** | 1% – 5% of monthly budget | Automated 2-minute canary rollback prevents one bad PR from freezing the whole month. |
| **Healthy Budget Utilization** | 40% – 80% spent/month | $< 10\%$ spent means over-caution; $> 100\%$ spent means chronic instability. |
| **Freeze Override Quorum** | CTO + CPO joint sign-off | High friction ensures freezes are only bypassed for existential business needs. |

---

## 7. Protocol / Mechanism Deep Dive: The Error Budget State Machine

```mermaid
stateDiagram-v2
    [*] --> Green: Budget > 50%
    Green --> Yellow: 20% - 50%
    Yellow --> Orange: 1% - 20%
    Orange --> Red: <= 0% (FREEZE)
    Red --> Orange: Window Clears
    Orange --> Green: Hardened (> 50%)

    Green : Full Velocity + Chaos
    Yellow : Caution (60m Canary)
    Orange : Tech Lead Sign-off
    Red : FEATURE FREEZE
```

| Question | SRE Design Answer |
| :--- | :--- |
| **Who signs the Error Budget Policy?** | Product Management, Engineering Leadership, and SRE Lead—*before* an outage happens. |
| **What happens if a team refuses to honor a Red freeze?** | CI/CD deployment tokens are programmatically revoked when `job:error_budget_remaining:percent30d <= 0`. |
| **Should planned maintenance count against the budget?** | If users experience downtime, **yes**—users do not care whether an outage was "planned" or "unplanned." This incentivizes zero-downtime blue/green migrations. |
| **When NOT to use a strict automated CI/CD freeze?** | During active incident mitigation! A Red budget must **never** block a rollback or an emergency fix for the outage currently burning the budget. |

---

## 8. Hierarchical Budgets & Design Rules

| Slice | Rule | Control |
| :--- | :--- | :--- |
| **Incident vs. Innovation Split** | Reserve 50% of budget for unexpected outages; spend 50% on velocity and chaos drills. | Quarterly budget allocation review. |
| **Rollback Exemption** | Automated rollbacks and P0 incident hotfixes always bypass the Red feature freeze gate. | CI/CD `deploy_type=rollback\|cve` pipeline flag. |
| **Shared Platform Budgets** | Core infra (Auth, Postgres, Ingress) must hold a tighter SLO (e.g., 99.99%) than downstream apps (99.9%). | Tiered SLO catalog per service criticality. |
| **Recording Rule Caching** | Precompute 30d SLIs via Prometheus `PrometheusRule` every 5 minutes. | `job:error_budget_remaining:percent30d`. |
| **Post-Freeze Exit Criteria** | Lifting a freeze requires budget $> 0\%$ AND completion of P1 post-mortem action items. | SRE + Product weekly sync. |

---

## 9. Top Mitigations for Error Budget Governance

1. **Automate the CI/CD Release Gate (With Rollback Bypass):** Query Prometheus in your GitHub Actions / ArgoCD pipeline; block new feature deploys at $\le 0\%$ while always permitting rollbacks and CVE hotfixes.
2. **Use Progressive 1% Canaries:** Limit the blast radius of any single bad commit so it burns $< 3\%$ of monthly budget before auto-reverting.
3. **Count Planned Maintenance Against the Budget:** Forces engineering to adopt zero-downtime online schema migrations (expand-and-contract) and rolling Kubernetes updates.
4. **Never Use Calendar Months:** Always use a rolling 28-day or 30-day PromQL window to prevent end-of-month freezes and 1st-of-the-month deploy stampedes.
5. **Distinguish Availability Budgets from Latency Budgets:** A service can have 100% availability while burning 100% of its latency budget during a DB slowdown; gate deploys on **both**.
6. **Run Scheduled Chaos Drills When Budget $> 50\%$:** Proactively spend excess budget to validate failover automation rather than letting it expire unused.

---

## 10. Production Reference / War Story: The Black Friday Freeze Defiance (`INC-5509`)

```text
INCIDENT SUMMARY: INC-5509
SEVERITY: P1 - Executive Breach and Financial Catastrophe
IMPACT: $4.2M in abandoned shopping carts; 4-hour complete checkout failure during peak Black Friday traffic.
ROOT CAUSE: Product management overrode an exhausted error budget policy to push an unvetted recommendation feature.
```

### Incident Timeline

**Phase 1: Budget Exhausted & Executive Override**

```mermaid
sequenceDiagram
    autonumber
    participant PM as Product Mgmt
    participant SRE as SRE Lead
    participant CI as Deploy Pipeline

    Note over SRE: 30d Error Budget at -12% (Freeze active)
    PM->>SRE: Must deploy AI Upsell for Black Friday
    SRE-->>PM: Denied (error budget depleted)
    PM->>CI: Force deploy with exec override token
```

**Phase 2: Surge & Schema-Locked Outage**

```mermaid
sequenceDiagram
    autonumber
    participant User as 250k Shoppers
    participant App as Checkout Service
    participant PM as Product Mgmt

    Note over App: AI Upsell v2.1 deployed
    User->>App: 15,000 checkouts/min surge
    Note over App: Unindexed SQL saturates Postgres -> crash-loop
    App-->>User: HTTP 504 Gateway Timeout
    Note over PM: Rollback fails (non-backward-compatible schema)
```

### Root Cause & Fix

- **The Breakdown:** The Error Budget Policy existed on paper only. Under commercial pressure, leadership bypassed the freeze without canary testing or backward-compatible database migrations.
- **The Remediation:**
  1. Programmatically locked CI/CD: deployment tokens are automatically invalidated when `job:error_budget_remaining:percent30d <= 0`.
  2. Required joint cryptographic approval from both **CTO** and **CPO** for any freeze override.
  3. Mandated **expand-and-contract backward-compatible migrations** so every deploy supports instant automated rollback.

---

## 11. Multi-Language Production Code Tabs: Automated CI/CD Error Budget Gate

````carousel
```go
// budget_gate.go
package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"time"
)

type PrometheusResponse struct {
	Status string `json:"status"`
	Data   struct {
		Result []struct {
			Value []interface{} `json:"value"`
		} `json:"result"`
	} `json:"data"`
}

func checkErrorBudget(service string, sloTarget float64) (float64, error) {
	query := fmt.Sprintf(
		`(1 - (sum(rate(http_requests_total{service="%s",status=~"5.."}[30d])) / sum(rate(http_requests_total{service="%s"}[30d])))) / (1 - %f) * 100`,
		service, service, sloTarget,
	)

	client := &http.Client{Timeout: 5 * time.Second}
	req, err := http.NewRequest("GET", "http://prometheus:9090/api/v1/query", nil)
	if err != nil {
		return 0, err
	}
	q := req.URL.Query()
	q.Add("query", query)
	req.URL.RawQuery = q.Encode()

	resp, err := client.Do(req)
	if err != nil {
		return 0, err
	}
	defer resp.Body.Close()

	var result PrometheusResponse
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return 0, err
	}
	if len(result.Data.Result) == 0 {
		return 100.0, nil
	}

	var budgetPct float64
	fmt.Sscanf(result.Data.Result[0].Value[1].(string), "%f", &budgetPct)
	return budgetPct, nil
}

func main() {
	service := "checkout-service"
	remaining, err := checkErrorBudget(service, 0.999)
	if err != nil {
		fmt.Printf("Metrics error: %v\n", err)
		os.Exit(1)
	}
	fmt.Printf("Service: %s | Remaining 30d Budget: %.2f%%\n", service, remaining)
	if remaining <= 0.0 {
		fmt.Println("DEPLOYMENT BLOCKED: Error budget exhausted! Feature freeze active.")
		os.Exit(1)
	}
	fmt.Println("DEPLOYMENT APPROVED.")
}
```
<!-- slide -->
```typescript
// budget_gate.ts
interface PromVector {
  status: string;
  data: {
    result: Array<{ value: [number, string] }>;
  };
}

export async function evaluateDeploymentGate(
  serviceName: string,
  slo: number = 0.999,
  deployType: 'feature' | 'rollback' | 'cve' = 'feature'
): Promise<{ allowed: boolean; remainingPct: number; reason: string }> {
  if (deployType === 'rollback' || deployType === 'cve') {
    return { allowed: true, remainingPct: 0, reason: `Bypass granted for ${deployType}.` };
  }

  const promql = `(1 - (sum(rate(http_requests_total{service="${serviceName}",status=~"5.."}[30d])) / sum(rate(http_requests_total{service="${serviceName}"}[30d])))) / (1 - ${slo}) * 100`;
  const url = `http://prometheus:9090/api/v1/query?query=${encodeURIComponent(promql)}`;

  const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`Prometheus HTTP ${res.status}`);

  const json = (await res.json()) as PromVector;
  const valStr = json.data.result[0]?.value[1] ?? '100';
  const remainingPct = parseFloat(valStr);

  if (remainingPct <= 0) {
    return {
      allowed: false,
      remainingPct,
      reason: `Feature Freeze: 30-day error budget depleted (${remainingPct.toFixed(1)}%).`,
    };
  }
  return {
    allowed: true,
    remainingPct,
    reason: `Healthy: ${remainingPct.toFixed(1)}% of error budget remains.`,
  };
}
```
<!-- slide -->
```python
# budget_gate.py
import os
import sys
import urllib.parse
import urllib.request
import json


def verify_release_gate(service: str, target_slo: float = 0.999, deploy_type: str = "feature") -> bool:
    if deploy_type in ("rollback", "cve"):
        print(f"GATE BYPASS: Emergency {deploy_type} permitted regardless of budget.")
        return True

    promql = (
        f'(1 - (sum(rate(http_requests_total{{service="{service}",status=~"5.."}}[30d])) '
        f'/ sum(rate(http_requests_total{{service="{service}"}}[30d])))) '
        f'/ (1 - {target_slo}) * 100'
    )
    url = f"http://prometheus:9090/api/v1/query?query={urllib.parse.quote(promql)}"

    try:
        with urllib.request.urlopen(url, timeout=5) as resp:
            data = json.loads(resp.read().decode())
        results = data.get("data", {}).get("result", [])
        remaining = float(results[0]["value"][1]) if results else 100.0
        print(f"[{service}] Remaining 30-Day Error Budget: {remaining:.2f}%")

        if remaining <= 0.0:
            print("GATE REJECTED: Error budget exhausted! Deployments suspended.", file=sys.stderr)
            return False
        print("GATE APPROVED: Sufficient error budget available.")
        return True
    except Exception as exc:
        print(f"Failed to query Prometheus: {exc}", file=sys.stderr)
        return False


if __name__ == "__main__":
    mode = os.getenv("DEPLOY_TYPE", "feature")
    if not verify_release_gate("payment-gateway", target_slo=0.999, deploy_type=mode):
        sys.exit(1)
```
<!-- slide -->
```csharp
// BudgetGate.cs
using System;
using System.Net.Http;
using System.Text.Json;
using System.Threading.Tasks;

public static class BudgetGate
{
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(5) };

    public static async Task<int> Main(string[] args)
    {
        string service = args.Length > 0 ? args[0] : "checkout-service";
        string deployType = Environment.GetEnvironmentVariable("DEPLOY_TYPE") ?? "feature";
        if (deployType is "rollback" or "cve")
        {
            Console.WriteLine($"GATE BYPASS: {deployType} permitted.");
            return 0;
        }

        double slo = 0.999;
        string promql = $"(1 - (sum(rate(http_requests_total{{service=\"{service}\",status=~\"5..\"}}[30d])) / sum(rate(http_requests_total{{service=\"{service}\"}}[30d])))) / (1 - {slo}) * 100";
        string url = $"http://prometheus:9090/api/v1/query?query={Uri.EscapeDataString(promql)}";

        var json = await Http.GetStringAsync(url);
        using var doc = JsonDocument.Parse(json);
        var result = doc.RootElement.GetProperty("data").GetProperty("result");

        double remaining = result.GetArrayLength() > 0
            ? double.Parse(result[0].GetProperty("value")[1].GetString()!)
            : 100.0;

        Console.WriteLine($"[{service}] Remaining 30d Error Budget: {remaining:F2}%");
        if (remaining <= 0.0)
        {
            Console.Error.WriteLine("GATE REJECTED: Error budget exhausted!");
            return 1;
        }
        Console.WriteLine("GATE APPROVED.");
        return 0;
    }
}
```
````

---

## 12. Hands-On CLI Verification Workflows

### Declarative Prometheus Error Budget Recording Rules

Precompute 30-day error budget metrics every 5 minutes using a `PrometheusRule` so CI gates return in milliseconds:

```yaml
apiVersion: monitoring.coreos.com/v1
kind: PrometheusRule
metadata:
  name: error-budget-recording-rules
  namespace: monitoring
spec:
  groups:
    - name: error_budget.rules
      interval: 5m
      rules:
        - record: job:http_availability:ratio_rate30d
          expr: |
            sum by (service) (rate(http_requests_total{status!~"5.."}[30d]))
            /
            sum by (service) (rate(http_requests_total[30d]))

        - record: job:error_budget_remaining:percent30d
          expr: |
            (job:http_availability:ratio_rate30d - 0.999) / (1 - 0.999) * 100
```

### Step 1: Query the Precomputed Error Budget Recording Rule

```bash
curl -s -G "http://localhost:9090/api/v1/query" \
  --data-urlencode 'query=job:error_budget_remaining:percent30d{service="checkout-service"}'
```

**Expected Output:**
```json
{
  "status": "success",
  "data": {
    "resultType": "vector",
    "result": [
      {
        "metric": { "service": "checkout-service" },
        "value": [1712498200.123, "72.45"]
      }
    ]
  }
}
```

### Step 2: Simulate CI/CD Gate Evaluation Locally

```bash
python3 -c "total=10_000_000; slo=0.999; err=8000; allowed=total*(1-slo); print(f'Remaining: {(1-err/allowed)*100:.1f}%')"
```

---

## 13. Common Mistakes to Avoid

1. **Treating an Unspent Error Budget as a Trophy:** 100% remaining budget means you moved too slowly and over-invested in stability.
2. **Using Calendar Months Instead of Rolling 30-Day Windows:** Creates artificial freezes followed by dangerous 1st-of-the-month deploy stampedes.
3. **Writing Advisory-Only Policies:** Without programmatic CI/CD enforcement, freezes get overridden during high-pressure launches.
4. **Blocking Rollbacks During a Feature Freeze:** A Red gate must stop *new features*, never emergency rollbacks or P0 CVE patches.
5. **Excluding Planned Maintenance from the Budget:** Hides real user downtime instead of incentivizing zero-downtime migrations.
6. **Running Heavy `[30d]` Raw PromQL Queries in Every CI Job:** Always precompute 30-day ratios via Prometheus Recording Rules.
7. **Forgetting Latency Error Budgets:** A service can have 100% HTTP 200s while timing out at 3 seconds and breaching its latency SLO.

---

## 14. Key Terms Glossary

| Key Term | Definition |
| :--- | :--- |
| **Error Budget** | Allowable unreliability margin ($100\% - \text{SLO}$) over a rolling window. |
| **Error Budget Policy** | Pre-signed agreement specifying release gates and sprint reallocations as budget depletes. |
| **Rolling Window** | Sliding time horizon (e.g., 30 days) where oldest telemetry ages out continuously. |
| **Feature Freeze** | Automated suspension of non-critical feature releases when remaining budget $\le 0\%$. |
| **Prometheus Recording Rule** | Precomputed PromQL expression evaluated periodically and stored as a new time series. |
| **CVE Exception** | Policy carve-out permitting emergency security patches during a feature freeze. |
| **Canary Soak Time** | Duration a new release runs on a small traffic slice (1%–5%) before full promotion. |
| **Expand-and-Contract** | Backward-compatible database migration pattern enabling instant zero-downtime rollbacks. |
| **Chaos Engineering** | Deliberate fault injection in production to verify resilience while budget is healthy. |
| **Blast Radius** | Maximum percentage of users or requests affected by a single faulty deployment. |

---

## 15. System Design & SRE Interview Questions & Answers

### Basic Conceptual Questions

<details>
<summary><strong>Q1: What is an Error Budget and how is it calculated? [BASIC]</strong></summary>

An Error Budget is $100\% - \text{SLO}$. For a 99.9% SLO over 30 days (43,200 minutes) or 10,000,000 requests, the error budget is 0.1%: **43.2 minutes** of downtime or **10,000 failed requests**.
</details>

<details>
<summary><strong>Q2: If your service ends the quarter with 100% of its error budget left, what went wrong? [BASIC]</strong></summary>

You over-engineered stability at the expense of velocity. You likely shipped features too slowly, added excessive manual QA gates, avoided necessary refactoring, or over-provisioned infrastructure. Healthy teams aim to spend 40%–80% of their budget on rapid releases and chaos drills.
</details>

<details>
<summary><strong>Q3: Why must Error Budgets use a rolling window rather than calendar months? [BASIC]</strong></summary>

Calendar windows create two perverse incentives: an outage on day 5 freezes the team for 25 days, and on the 1st of the next month the budget snaps back to 100%, triggering a dangerous "release stampede" of accumulated untested code. A rolling 30-day window smooths recovery continuously.
</details>

<details>
<summary><strong>Q4: What is a Prometheus Recording Rule and why is it critical for Error Budgets? [BASIC]</strong></summary>

A Recording Rule precomputes an expensive PromQL query (like a 30-day `rate()`) on a schedule (e.g., every 5 minutes) and saves it as a lightweight metric. CI/CD gates and Grafana dashboards can then query `job:error_budget_remaining:percent30d` in milliseconds without overloading Prometheus.
</details>

### Scenario-Based Architecture Questions

<details>
<summary><strong>Q5: Your error budget is at -10% (Red), and a critical RCE vulnerability is discovered. What do you do? [SCENARIO]</strong></summary>

Deploy the security patch immediately. Every well-designed Error Budget Policy includes an explicit **Emergency Security / CVE Exception**, because an active RCE or data-breach risk is existential and far outweighs transient availability risk.
</details>

<details>
<summary><strong>Q6: A VP demands an override of a Red feature freeze for a marketing launch. How should SRE respond? [SCENARIO]</strong></summary>

The SRE Lead should not rely on personal persuasion. Point to the pre-signed Error Budget Policy: either the automated CI/CD gate requires joint **CTO + CPO** cryptographic sign-off (forcing executive accountability for the risk), or the team ships behind a dark-launch feature flag at 1% canary with automated 2-minute rollback.
</details>

<details>
<summary><strong>Q7: How do you prevent a single bad deployment from consuming 100% of your monthly error budget? [SCENARIO]</strong></summary>

Combine **progressive canary rollouts** (1% traffic first) with **automated canary analysis** that aborts and rolls back within 2 minutes if error rate spikes. At 1% traffic for 2 minutes, even a 100% broken build only burns $0.01 \times \frac{2}{43,200} = 0.0046\%$ of the 30-day window—leaving 95%+ of the budget intact.
</details>

<details>
<summary><strong>Q8: Should planned database maintenance windows be excluded from the Error Budget? [SCENARIO]</strong></summary>

No. End users experience downtime regardless of whether it was "scheduled" at 2 AM. Counting planned maintenance against the error budget creates the right engineering incentive to invest in online, zero-downtime migrations and blue/green deployments.
</details>

### Advanced & Tricky Interview Questions

<details>
<summary><strong>Q9: Your CI/CD pipeline blocks deployments when the error budget is <= 0%. What happens during an active outage? [TRICKY]</strong></summary>

If your CI/CD gate blocks *all* deployments blindly, you will block the emergency rollback or hotfix needed to stop the active outage! Your gate must inspect `deploy_type`: **always allow `rollback` and `cve`**, and only block `feature` deployments.
</details>

<details>
<summary><strong>Q10: How do you reconcile Error Budgets when a platform service (Auth) is shared by 20 downstream product teams? [TRICKY]</strong></summary>

The shared Auth service must hold a strictly tighter SLO (e.g., `99.99%`) than its downstream consumers (`99.90%`). Furthermore, Auth outages must be attributed to Auth's error budget—not used to unfairly freeze downstream product teams—while downstream teams should implement local JWT verification / caching so transient Auth blips don't cascade.
</details>

<details>
<summary><strong>Q11: What happens to a 30-day request-based error budget if traffic drops by 90% during a weekend? [TRICKY]</strong></summary>

In a request-based budget, a 5-minute outage during peak Monday traffic burns far more budget than a 5-minute outage at 3 AM Sunday. This is actually desirable because it weights reliability by **user impact** rather than wall-clock time. However, during extreme low-traffic periods, even 2–3 failed requests can spike the short-window rate—requiring minimum-request-volume guards in alerting.
</details>

<details>
<summary><strong>Q12: Can a service pass its 99.9% availability budget while failing its business reliability goals? [TRICKY]</strong></summary>

Yes—if you only budget **availability** (`non-5xx`) and ignore **latency** and **correctness**. If a database lock slows every checkout to 8 seconds (`HTTP 200`), users abandon their carts while availability stays 100%. Always pair an Availability Error Budget with a Latency Error Budget.
</details>

---

> [!cheatsheet] Error Budgets & Release Policies — Master Cheat Sheet
> ### 1. Core Equations
> - `Error Budget = 100% - SLO`
> - `Allowed Failures = Total Valid Requests * (1 - SLO)`
> - `Allowed Downtime = Window Minutes * (1 - SLO)` (`30d @ 99.9% = 43.2 min`)
> - `Remaining Budget % = ((Actual SLI - SLO) / (1 - SLO)) * 100%`
>
> ### 2. Policy State Machine
> - `Green (50–100%)` -> Full velocity, chaos drills, 10m canary
> - `Yellow (20–50%)` -> Extended 60m canary, latency regression audit
> - `Orange (1–20%)` -> Pause refactors, Tech Lead deploy sign-off
> - `Red (<= 0%)` -> Feature freeze (CI/CD blocks `feature`; `rollback` and `cve` allowed)
>
> ### 3. Release Governance Checklist
> - [ ] Evaluate SLOs on a rolling 30-day window (never calendar-month cliffs)
> - [ ] Precompute 30d ratios with Prometheus Recording Rules (5m interval)
> - [ ] Exempt `rollback` and P0 `cve` security patches from CI/CD freezes
> - [ ] Pair Availability Error Budgets with Latency Error Budgets

---

## Interview questions

> [!interview]
> **Your CI/CD pipeline blocks deployments when the error budget is `<= 0%`. What happens during an active outage?**  
> If the gate blocks all deployments blindly, it blocks the emergency rollback or hotfix needed to stop the outage. The gate must inspect `deploy_type` and always allow `rollback` and `cve` deployments while blocking only `feature` releases.

> [!interview]
> **Why must Error Budgets use a rolling 30-day window rather than calendar months?**  
> Calendar windows create two bad incentives: an outage on day 5 freezes a team for 25 days, and on the 1st of the next month the budget snaps back to 100%, triggering a dangerous "release stampede" of accumulated changes. Rolling windows recover smoothly day by day.

> [!interview]
> **How do you prevent a single bad deployment from consuming 100% of your monthly error budget?**  
> Route new releases through a 1% progressive canary with automated canary analysis that aborts within 2 minutes on error spikes. Even a 100% broken build at 1% traffic for 2 minutes burns only `0.0046%` of a 30-day window.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Error Budgets & Release Policies Quiz](/practice/quiz/learn-sre-02-error-budgets/).

<details>
<summary><strong>1. A service serves 10,000,000 valid requests in 30 days with a 99.90% SLO. How many failed requests are in its Error Budget?</strong></summary>

`10,000,000 * (1 - 0.999) = 10,000` failed requests.
</details>

<details>
<summary><strong>2. If 8,000 of those 10,000 allowed failures have occurred, what is the Remaining Error Budget (%)?</strong></summary>

`(1 - 8,000 / 10,000) * 100% = 20.0%`.
</details>

<details>
<summary><strong>3. Should planned database maintenance downtime be excluded from the Error Budget?</strong></summary>

No — users experience downtime regardless of whether it was scheduled, so counting it incentivizes zero-downtime migrations and blue/green deploys.
</details>

<details>
<summary><strong>4. Why are Prometheus Recording Rules essential for Error Budget CI/CD gates?</strong></summary>

They precompute expensive 30-day `rate()` queries on a schedule (e.g., every 5 minutes) so CI/CD gates and dashboards read a lightweight metric in milliseconds.
</details>

<details>
<summary><strong>5. How should a shared platform service (like Auth) relate to downstream product SLOs?</strong></summary>

The shared platform service must hold a strictly tighter SLO (e.g., `99.99%` vs. `99.90%`), and downstream services should cache/verify locally so transient Auth blips don't unfairly freeze product teams.
</details>

<details>
<summary><strong>6. Can a service pass its 99.9% availability budget while still failing users?</strong></summary>

Yes — if latency spikes to 8 seconds on HTTP 200s, availability stays 100% while users abandon carts. Always pair Availability and Latency Error Budgets.
</details>

---

## Summary

- **Error Budgets operationalize SLOs:** `100% - SLO` turns reliability into a finite currency shared by Product and SRE.
- **Rolling windows prevent stampedes:** A 30-day sliding window recovers gradually without calendar-month cliffs.
- **Automate the policy in CI/CD:** Enforce Green/Yellow/Orange/Red gates programmatically while always exempting `rollback` and `cve` deploys.
- **Protect the budget with canaries and recording rules:** 1% canaries bound blast radius and recording rules keep 30-day queries fast.
- **Next:** Move to [03-slo-dashboards-and-burn-rate-alerts](../03-slo-dashboards-and-burn-rate-alerts/README.md) to alert on budget burn rate instead of noisy static thresholds.

---

## Further Reading & Sources

- **Beyer, Jones, Petoff, Murphy** — *Site Reliability Engineering* (O'Reilly), Chapter 3: Embracing Risk.
- **Google SRE Workbook** — *Example Error Budget Policy* (Chapter 2 & Appendix).
- **Alex Hidalgo** — *Implementing Service Level Objectives* (O'Reilly), Chapter 7: Error Budgets.
- **Prometheus Documentation** — *Recording Rules & Alerting Rules*.

---

## Next

Continue to **[03-slo-dashboards-and-burn-rate-alerts](../03-slo-dashboards-and-burn-rate-alerts/README.md)** to build the pinnacle of SRE alerting: Multi-Window Multi-Burn-Rate alerts that catch outages before they consume your budget.
