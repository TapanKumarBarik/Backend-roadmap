# 03 - Grafana: Dashboards and Visualization

<!-- hero: hld -->
**Track 12: Observability Deep Dive · Lesson 4 of 9** · Prerequisites: [01 - Prometheus Fundamentals](../01-prometheus-fundamentals/README.md), [02 - PromQL in Depth](../02-promql-in-depth/README.md)

> [!sixty]
> 1. **Design dashboards around RED and USE.** Put **RED** (Rate, Errors, Duration) at the top for user-facing services and **USE** (Utilization, Saturation, Errors) below for nodes, disks, and pools.
> 2. **Grafana is a stateless query dispatcher.** It stores no telemetry of its own; instead it fans out PromQL, LogQL, and TraceQL queries to Prometheus, Loki, and Tempo on load.
> 3. **Use `$__rate_interval` instead of hardcoded `[5m]`.** Hardcoded windows break when zooming out to 30 days or zooming in to 5 minutes; `$__rate_interval` adapts to panel step and scrape interval.
> 4. **Chain template variables cleanly.** Scope `$pod` with `label_values(kube_pod_info{namespace="$namespace"}, pod)` and refresh `On variable value change` so dropdowns never show stale pods.
> 5. **Provision dashboards as code via GitOps.** UI-clicked edits inside a provisioned Grafana Pod are wiped on restart; export JSON models into `ConfigMaps` or Terraform/Foundation SDK.

> [!TIP]
> **The Golden Rule of Dashboard Architecture**: **Organize by intent, not by infrastructure.** Structure your operational dashboards around the **RED Method (Rate, Errors, Duration)** at the top for customer-facing services, and the **USE Method (Utilization, Saturation, Errors)** at the bottom for underlying infrastructure. Never click-build permanent production dashboards in the web UI; treat dashboards as version-controlled **JSON artifacts deployed via Kubernetes ConfigMaps and GitOps**.

## Roadmap

A dashboard full of 40 unorganized gauges slows down incident response instead of speeding it up—and if someone built it by clicking in the Grafana UI, a single Pod restart can wipe it out.

After this lecture you will be able to:
- Structure service and infrastructure dashboards using the RED and USE methodologies.
- Build chained template variables (`$namespace` -> `$pod`) and dynamic `$__rate_interval` PromQL panels.
- Combine Prometheus, Loki, and Tempo panels into a unified Grafana investigation view.
- Provision version-controlled dashboards declaratively using Kubernetes `ConfigMaps` and the Grafana sidecar.

> [!key]
> Effective dashboards answer "are users hurting?" in 5 seconds at the top (RED) and "which resource is saturated?" below (USE)—while living in Git rather than Grafana's local SQLite state.

<!-- play: learn-obs-budget-lab -->

---

## 1. Visual Mental Models: The Unified Pane of Glass

Grafana stores no telemetry of its own; it acts as a high-performance query dispatcher and rendering engine querying disparate data sources simultaneously:

**Step 1: Dashboard Load & Variable Evaluation**

```mermaid
sequenceDiagram
    autonumber
    actor SRE as Engineer / Browser
    participant Grafana as Grafana Server

    SRE->>Grafana: Open Dashboard (namespace="prod", pod="order-api-x")
    Grafana->>Grafana: Evaluate chained template variables
```

**Step 2: Parallel Metrics & Logs Queries**

```mermaid
sequenceDiagram
    autonumber
    participant Grafana as Grafana Server
    participant Prom as Prometheus (Metrics)
    participant Loki as Loki (Logs)

    par Query Metrics
        Grafana->>Prom: rate(http_requests_total{pod="order-api-x"}[$__rate_interval])
        Prom-->>Grafana: Time series vector
    and Query Logs
        Grafana->>Loki: {pod="order-api-x"} |= "error"
        Loki-->>Grafana: Timestamped log streams
    end
```

**Step 3: Trace Query & Unified Dashboard Render**

```mermaid
sequenceDiagram
    autonumber
    actor SRE as Engineer / Browser
    participant Grafana as Grafana Server
    participant Tempo as Tempo (Traces)

    Grafana->>Tempo: Query traceId="4bf92f3577b34da6"
    Tempo-->>Grafana: Return Span DAG
    Grafana-->>SRE: Render unified multi-panel dashboard
```

> [!model]
> Think of Grafana as an **air-traffic control console**: Prometheus radar shows traffic volume and errors (RED), node sensors show runway saturation (USE), and clicking a blip pulls up the flight's trace and log transcript without leaving the screen.

> [!pitfall]
> **Hardcoding `[1m]` or `[5m]` in `rate()` panels or leaving template variables on `On Dashboard Load`.** Hardcoded intervals either drop data when zoomed out or smear spikes when zoomed in (`$__rate_interval` solves both), and unchained variables leave dead pods in dropdowns.

---

### Dashboard Information Architecture: The RED Method

To reduce cognitive overload during high-stress production incidents, layout panels vertically according to diagnostic priority:

**Tier 1: At-a-Glance Executive Health (Stat Panels)**

```mermaid
flowchart TD
    subgraph Row1 ["TIER 1: Executive Health (Stat Panels)"]
        Stat1["Availability: 99.98% (Target 99.9%)"]
        Stat2["Live Traffic: 12,450 req/sec"]
        Stat3["Error Ratio: 0.04% (<0.5%)"]
        Stat4["P99 Latency: 84ms (<200ms)"]
    end
```

**Tier 2: The RED Method (Time Series Panels)**

```mermaid
flowchart TD
    subgraph Row2 ["TIER 2: The RED Method"]
        RED1["RATE: Inbound Request Throughput (req/s by endpoint)"]
        RED2["ERRORS: 4xx & 5xx HTTP Error Rate (by status code)"]
        RED3["DURATION: P50, P90, P99 Latency & Heatmaps"]
    end
```

**Tier 3: The USE Method (Underlying Infrastructure)**

```mermaid
flowchart TD
    subgraph Row3 ["TIER 3: The USE Method"]
        USE1["UTILIZATION: Container CPU & Memory vs Limits"]
        USE2["SATURATION: JVM GC & Go Goroutine Counts"]
        USE3["ERRORS: Network Drops, Conntrack Full, Restarts"]
    end
```

---

## 2. Technical Comparison: Panel Visualization Types

### Visualization Selection Matrix

| Visualization Type | Data Shape Expected | Best Used For | Anti-Pattern Warning |
| :--- | :--- | :--- | :--- |
| **Time Series** | Vector with multiple timestamp samples | Tracking throughput, CPU%, latency trends over time | Do not use for current singleton values (use Stat) |
| **Stat** | Single scalar or current vector sample | High-level KPI status tiles, SLO error budget remaining | Avoid plotting 50 series into one tile |
| **Bar Gauge** | Categorical series with current value | Comparing CPU across 10 worker nodes | Do not use for long-term historical trending |
| **Heatmap** | Histogram bucket distribution (`le`) | Visualizing multi-modal latency distributions & tail spikes | Requires `sum by (le)` buckets |
| **Logs** | Chronological text streams | Live log tails correlated with metric spikes | Never query unbounded broad time ranges without label filters |
| **Node Graph** | Directed Acyclic Graph (Edges & Nodes) | Visualizing microservice call DAGs and network latency | Requires distributed tracing backend (Tempo) |

---

### Template Variables Syntax Reference

Grafana variables transform static dashboards into dynamic, reusable templates:

```text
# 1. Query all available namespaces:
label_values(kube_pod_info, namespace)

# 2. Chained variable: Query pods belonging strictly to selected $namespace:
label_values(kube_pod_info{namespace="$namespace"}, pod)

# 3. Query all endpoints for a specific service:
label_values(http_requests_total{service="order-api"}, path)

# 4. Built-in Dynamic Variables:
$__interval          # Dynamically chosen range (e.g. 15s or 1m) based on panel width
$__rate_interval     # Guarantees range is at least (4 * scrape_interval) to prevent empty rate()
$__range             # Current dashboard full time range (e.g. 6h or 24h)
```

---

## 3. Production War Story: The Dashboard UI Freeze & Database Denial-of-Service

### Incident Overview
A global payment processing platform experienced a major latency degradation during morning market opening. To monitor the incident, 45 engineers and managers opened the "Payment Processing Master Dashboard."

The dashboard contained 32 individual panels. Several panels executed raw unaggregated PromQL queries over 24-hour windows with auto-refresh set to `5s`. Within 2 minutes of the engineers opening their browsers, the Prometheus server was hit with over 1,200 complex PromQL queries per minute. Prometheus thread pool saturated, memory surged from 8GB to 64GB, and the server locked up completely, blinding both the incident response team and the automated Kubernetes autoscaler.

### The Catastrophic Failure Sequence

**Step 1: Unbounded Auto-Refresh DDoS**

```mermaid
sequenceDiagram
    autonumber
    actor Team as 45 Responders
    participant Browser as 45 Browser Tabs
    participant Grafana as Grafana Server

    Team->>Browser: Open Master Dashboard (5s refresh, 24h)
    Note over Browser: 45 users x 32 panels = 1,440 queries / 5s
    Browser->>Grafana: Dispatch 288 req/sec PromQL stream
```

**Step 2: TSDB Thread Pool Exhaustion & Blackout**

```mermaid
sequenceDiagram
    autonumber
    participant Grafana as Grafana Server
    participant Prom as Prometheus (20 Threads)
    participant Alert as PagerDuty Alerts

    Grafana->>Prom: Forward 288 req/sec raw queries
    Note over Prom: 20 threads blocked, CPU 100%, RAM 64GB
    Prom-->>Grafana: HTTP 504 Gateway Timeout
    Note over Prom,Alert: Alert loop freezes -> telemetry blackout!
```

### Root Cause Analysis
1. **Unbounded Auto-Refresh Rates**: The dashboard enabled a default refresh rate of `5s`. With 45 concurrent browser sessions, this generated an accidental Distributed Denial of Service (DDoS) against the monitoring backend.
2. **Missing Pre-Computed Recording Rules**: Complex panels evaluated heavy multi-hour quantile regressions on the fly rather than querying pre-computed recording rules (`job:http_request_duration:p99`).
3. **No Max Concurrent Query Limits**: Grafana's Prometheus data source lacked rate limits, forwarding every raw browser query directly to the TSDB.

### The Remediation & Permanent Hardening Rules
1. **Enforce Minimum Dashboard Refresh**: Set minimum auto-refresh to `30s` or `1m` across all shared team dashboards:
   ```json
   "refresh": "1m"
   ```
2. **Replace Heavy Queries with Recording Rules**: Replace live raw metric queries with pre-computed recording rules (from module 02).
3. **Configure Query Concurrency Limits**: In the Prometheus data source configuration, set `Max concurrent queries: 10` and enable query caching in Grafana.

---

## 4. Multi-Language Dashboards-as-Code Implementations

Production dashboards should never be created exclusively in the web UI. Below are automated Dashboard-as-Code generators in **Go**, **TypeScript**, and **Python** outputting version-controlled, production-ready Grafana JSON.

### Go Implementation (Grafana Foundation SDK)

```go
// cmd/gen-dashboard/main.go
package main

import (
	"encoding/json"
	"fmt"
	"log"
	"os"

	"github.com/grafana/grafana-foundation-sdk/go/common"
	"github.com/grafana/grafana-foundation-sdk/go/dashboard"
	"github.com/grafana/grafana-foundation-sdk/go/timeseries"
)

func main() {
	builder := dashboard.NewDashboardBuilder("Order Service RED Dashboard").
		Uid("order-service-red").
		Tags([]string{"production", "red-method", "backend"}).
		Refresh("30s").
		Time("now-1h", "now")

	// Panel 1: Inbound Request Rate (Time Series)
	ratePanel := timeseries.NewPanelBuilder().
		Title("HTTP Inbound Throughput (Rate)").
		Description("Per-second request rate partitioned by status code").
		Unit("reqps").
		WithTarget(common.NewDataqueryBuilder().
			Expr(`sum by (status) (rate(http_requests_total{service="order-api"}[$__rate_interval]))`).
			LegendFormat("{{status}}"))

	builder.WithPanel(ratePanel)

	builtDashboard, err := builder.Build()
	if err != nil {
		log.Fatalf("Failed to build dashboard: %v", err)
	}

	data, err := json.MarshalIndent(builtDashboard, "", "  ")
	if err != nil {
		log.Fatal(err)
	}

	if err := os.WriteFile("order-service-dashboard.json", data, 0644); err != nil {
		log.Fatal(err)
	}

	fmt.Println("Successfully generated order-service-dashboard.json")
}
```

---

### Node.js / TypeScript Implementation (Grafana Schema)

```typescript
// scripts/generateDashboard.ts
import fs from 'node:fs';

export interface GrafanaDashboard {
  title: string;
  uid: string;
  tags: string[];
  timezone: string;
  schemaVersion: number;
  refresh: string;
  panels: Array<Record<string, unknown>>;
}

export function buildRedDashboard(serviceName: string): GrafanaDashboard {
  return {
    title: `${serviceName} Operational Telemetry`,
    uid: `${serviceName}-ops-board`,
    tags: ['production', 'red', serviceName],
    timezone: 'utc',
    schemaVersion: 38,
    refresh: '1m',
    panels: [
      {
        id: 1,
        type: 'timeseries',
        title: 'Throughput (Requests/sec)',
        gridPos: { h: 8, w: 12, x: 0, y: 0 },
        targets: [
          {
            expr: `sum by (status) (rate(http_requests_total{service="${serviceName}"}[$__rate_interval]))`,
            legendFormat: 'Status {{status}}',
          },
        ],
      },
      {
        id: 2,
        type: 'timeseries',
        title: 'P99 Latency (Seconds)',
        gridPos: { h: 8, w: 12, x: 12, y: 0 },
        targets: [
          {
            expr: `histogram_quantile(0.99, sum by (le) (rate(http_request_duration_seconds_bucket{service="${serviceName}"}[$__rate_interval])))`,
            legendFormat: 'P99 Latency',
          },
        ],
      },
    ],
  };
}

const dashboardJson = JSON.stringify(buildRedDashboard('payment-api'), null, 2);
fs.writeFileSync('payment-api-dashboard.json', dashboardJson, 'utf8');
console.log('Generated payment-api-dashboard.json');
```

---

### Python Implementation (`grafanalib`)

```python
# scripts/gen_dashboard.py
from grafanalib.core import (
    Dashboard, TimeSeries, Target, GridPos,
    OPS_FORMAT, SECONDS_FORMAT, SHORT_FORMAT
)
from grafanalib._gen import DashboardEncoder
import json

def generate_dashboard(service_name: str) -> Dashboard:
    return Dashboard(
        title=f"{service_name.title()} Service RED Telemetry",
        uid=f"{service_name}-red-v1",
        tags=["production", "sre", service_name],
        timezone="utc",
        refresh="1m",
        panels=[
            TimeSeries(
                title="HTTP Request Rate (req/sec)",
                dataSource="Prometheus",
                targets=[
                    Target(
                        expr=f'sum by (status) (rate(http_requests_total{{service="{service_name}"}}[$__rate_interval]))',
                        legendFormat="{{status}}",
                    ),
                ],
                unit=OPS_FORMAT,
                gridPos=GridPos(h=8, w=12, x=0, y=0),
            ),
            TimeSeries(
                title="P99 Response Time",
                dataSource="Prometheus",
                targets=[
                    Target(
                        expr=f'histogram_quantile(0.99, sum by (le) (rate(http_request_duration_seconds_bucket{{service="{service_name}"}}[$__rate_interval])))',
                        legendFormat="P99",
                    ),
                ],
                unit=SECONDS_FORMAT,
                gridPos=GridPos(h=8, w=12, x=12, y=0),
            ),
        ],
    ).auto_panel_ids()

if __name__ == "__main__":
    board = generate_dashboard("order-service")
    with open("order-service-dashboard.json", "w") as f:
        json.dump(board.to_json_data(), f, sort_keys=True, indent=2, cls=DashboardEncoder)
    print("Generated order-service-dashboard.json")
```

---

## 5. Practical Hands-On Verification Laboratory

In this laboratory, you will configure a Grafana dashboard declaratively using a Kubernetes `ConfigMap` sidecar, verify automatic dashboard loading, and inspect template variable bindings.

### Step 1: Create Declarative Dashboard ConfigMap

Save as `03-dashboard-configmap.yaml`:

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: order-service-grafana-dashboard
  namespace: monitoring
  labels:
    grafana_dashboard: "1" # Sidecar watches for this label!
data:
  order-service.json: |
    {
      "annotations": { "list": [] },
      "editable": false,
      "fiscalYearStartMonth": 0,
      "graphTooltip": 1,
      "id": null,
      "links": [],
      "liveNow": false,
      "panels": [
        {
          "type": "stat",
          "title": "Cluster Pod Health Status",
          "gridPos": { "h": 6, "w": 6, "x": 0, "y": 0 },
          "targets": [
            {
              "expr": "sum(up)",
              "legendFormat": "Healthy Targets"
            }
          ]
        },
        {
          "type": "timeseries",
          "title": "Throughput by Method",
          "gridPos": { "h": 6, "w": 18, "x": 6, "y": 0 },
          "targets": [
            {
              "expr": "sum by (method) (rate(http_requests_total[$__rate_interval]))",
              "legendFormat": "{{method}}"
            }
          ]
        }
      ],
      "refresh": "1m",
      "schemaVersion": 38,
      "style": "dark",
      "tags": ["kubernetes", "production"],
      "time": { "from": "now-1h", "to": "now" },
      "timepicker": {},
      "timezone": "browser",
      "title": "Declarative Order Platform Telemetry",
      "uid": "decl-order-platform",
      "version": 1
    }
```

Apply to cluster:

```bash
kubectl apply -f 03-dashboard-configmap.yaml
```

---

### Step 2: Verify Grafana Sidecar Auto-Import

Inspect the Grafana sidecar container logs to verify it discovered the ConfigMap:

```bash
kubectl logs -n monitoring -l app.kubernetes.io/name=grafana -c grafana-sc-dashboard --tail=10
```

*Expected Terminal Output:*
```text
[INFO] ConfigMap "order-service-grafana-dashboard" found in namespace "monitoring"
[INFO] File "order-service.json" written to "/tmp/dashboards/order-service.json"
[INFO] Reloading Grafana dashboard provisioning... Done.
```

---

### Step 3: Verify Dashboard via Grafana REST API

Query the live Grafana API to confirm the dashboard exists:

```bash
kubectl port-forward -n monitoring svc/prometheus-grafana 3000:80 &

# Query dashboard metadata by UID
curl -s -u admin:prom-operator http://localhost:3000/api/dashboards/uid/decl-order-platform | jq '{title: .dashboard.title, panelsCount: (.dashboard.panels | length)}'
```

*Expected Terminal Output:*
```json
{
  "title": "Declarative Order Platform Telemetry",
  "panelsCount": 2
}
```

---

## 6. Command Quick-Reference Cheat Sheet

| UI Path / Command | Objective / Action | Example Scenario |
| :--- | :--- | :--- |
| `kubectl port-forward -n monitoring svc/kps-grafana 3000:80` | Forward local port to cluster Grafana | Local development and UI review |
| `label_values(metric, label)` | Populate template variable dropdown from Prometheus | Namespace and Pod selector filters |
| `grafana_dashboard: "1"` | Kubernetes ConfigMap label triggering sidecar reload | GitOps Dashboards-as-Code delivery |
| `$__rate_interval` | Optimal dynamic range window for `rate()` queries | Prevent `No Data` gaps on zoom out |
| `curl -u admin:pass http://.../api/dashboards/db` | Programmatically export or create dashboards | Automated CI/CD dashboard publishing |

---

## 7. Operational Validation Checkpoints

### Scenario 1: Panel Displays `No Data` When Zooming Out
**Context:** A time-series panel querying `rate(http_requests_total[30s])` works fine on a 15-minute window. However, when the user zooms out to `Last 7 Days`, every graph line disappears, displaying `No Data`.

<details>
<summary>View Diagnostic Workflow & Resolution</summary>

**Root Cause:**  
When viewing a 7-day range, Grafana downsamples the graph step to 15 minutes per pixel. A static 30-second window (`[30s]`) leaves gigantic 14.5-minute uncalculated voids between graph points, causing the visualization renderer to drop the line.

**Resolution Steps:**
Replace static time windows with Grafana’s built-in `$__rate_interval` variable:
```sql
rate(http_requests_total[$__rate_interval])
```
`$__rate_interval` automatically scales with the graph resolution, guaranteeing continuous, gap-free rendering across seconds or months.
</details>

---

### Scenario 2: Chained Variable `$pod` Fails to Update on `$namespace` Selection
**Context:** When users select a different namespace in the `$namespace` dropdown, the `$pod` dropdown continues displaying pods from the previous namespace.

<details>
<summary>View Diagnostic Workflow & Resolution</summary>

**Root Cause:**  
The `$pod` variable query is not scoped to `$namespace`, or the variable refresh policy is set to `On Dashboard Load` rather than `On Time Range Change` or `On Variable Change`.

**Resolution Steps:**
1. Update the variable query to incorporate the parent variable:
   ```sql
   label_values(kube_pod_info{namespace="$namespace"}, pod)
   ```
2. In the variable configuration settings, set **Refresh** to `On variable value change`.
</details>

---

### Scenario 3: Manually Edited Dashboard Reverts on Pod Restart
**Context:** An engineer adds 4 new panels in the Grafana UI and saves the dashboard. When the Grafana Pod is rescheduled, the changes are gone.

<details>
<summary>View Diagnostic Workflow & Resolution</summary>

**Root Cause:**  
The dashboard was provisioned via a Kubernetes `ConfigMap`. Grafana treats provisioned dashboards as read-only or overwrites local sqlite modifications whenever the provisioning sidecar restarts.

**Resolution Steps:**
1. After modifying a dashboard in the UI, export the JSON via **Dashboard Settings -> JSON Model**.
2. Commit the exported JSON into your GitOps repository or update the underlying Kubernetes `ConfigMap`.
</details>

---

## 8. Further Reading & Official Documentation

- [Grafana Official Documentation: Best Practices for Designing Dashboards](https://grafana.com/docs/grafana/latest/dashboards/build-dashboards/best-practices/)
- [The RED Method: How to Instrument Your Services](https://grafana.com/blog/2018/08/02/the-red-method-how-to-instrument-your-services/)
- [Grafana Community Dashboard Directory](https://grafana.com/grafana/dashboards/)
- [Grafana Sidecar Provisioning in Kubernetes](https://github.com/grafana/helm-charts/tree/main/charts/grafana#sidecar-for-dashboards)
- [Grafana Foundation SDK (Go & TypeScript)](https://github.com/grafana/grafana-foundation-sdk)

---

> [!cheatsheet] Grafana Dashboards — Master Cheat Sheet
> ### 1. Layout Methodologies
> - **RED Method (Services)** — **R**ate (RPS), **E**rrors (5xx %), **D**uration (P50/P95/P99 latency)
> - **USE Method (Resources)** — **U**tilization (% busy), **S**aturation (queue/throttling), **E**rrors (device/NIC errors)
>
> ### 2. Variables & Dynamic Intervals
> - `$__rate_interval` — Auto-calculates safe `rate()` window (`>= 4x scrape_interval` and `>= step`)
> - `label_values(kube_pod_info{namespace="$namespace"}, pod)` — Chained pod variable scoped by namespace
> - **Refresh: On variable value change** — Re-evaluates dependent dropdowns immediately
>
> ### 3. Dashboards-as-Code Checklist
> - [ ] Keep top row to 3–4 RED stat/time-series panels for 5-second triage
> - [ ] Export UI edits via **Dashboard Settings → JSON Model** into Git
> - [ ] Label provisioned `ConfigMaps` with `grafana_dashboard: "1"` for sidecar auto-discovery

---

## Interview questions

> [!interview]
> **When should you apply the RED method vs. the USE method on a Grafana dashboard?**  
> Apply **RED** (Rate, Errors, Duration) to request-driven microservices and APIs to measure user-facing health. Apply **USE** (Utilization, Saturation, Errors) to underlying infrastructure resources—CPU, memory, disk I/O, and thread/connection pools—to find physical bottlenecks.

> [!interview]
> **Why is `$__rate_interval` preferred over a fixed `[5m]` range in Grafana PromQL panels?**  
> A fixed `[5m]` window fails if the user zooms out to 30 days (resolution steps exceed 5m, missing data between steps) or if `scrape_interval` is 2m. `$__rate_interval` dynamically guarantees a window at least `4x` the scrape interval and wide enough for the panel's step size.

> [!interview]
> **How do you prevent UI-edited Grafana dashboards from disappearing when a Kubernetes Pod restarts?**  
> Disable ad-hoc persistence in ephemeral containers and provision dashboards declaratively via GitOps—storing exported JSON models in Kubernetes `ConfigMaps` (labeled `grafana_dashboard: "1"`) loaded by the Grafana provisioning sidecar.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Grafana Dashboards Quiz](/practice/quiz/learn-obs-03-grafana-dashboards/).

<details>
<summary><strong>1. What do the letters in the RED method stand for?</strong></summary>

**R**ate (requests per second), **E**rrors (failed requests), and **D**uration (request latency distribution).
</details>

<details>
<summary><strong>2. What does the "Saturation" metric in the USE method measure?</strong></summary>

Work queued up because a resource is at capacity—such as CPU run-queue length, CFS throttling, or connection pool wait time.
</details>

<details>
<summary><strong>3. Why should a dependent `$pod` variable filter by `{namespace="$namespace"}`?</strong></summary>

So changing `$namespace` immediately narrows `$pod` to pods actually running in that namespace instead of listing every pod in the cluster.
</details>

<details>
<summary><strong>4. Which Grafana built-in variable automatically scales the `rate()` window with panel zoom?</strong></summary>

`$__rate_interval`.
</details>

<details>
<summary><strong>5. Why do manual dashboard saves vanish on Pod restart in a provisioned Kubernetes Grafana deployment?</strong></summary>

Provisioned dashboards come from mounted `ConfigMaps` or provisioning files that overwrite or bypass ephemeral container SQLite storage on startup.
</details>

<details>
<summary><strong>6. How does the Grafana Helm chart's sidecar discover dashboard ConfigMaps?</strong></summary>

It watches Kubernetes `ConfigMaps` carrying a configured label (typically `grafana_dashboard: "1"`) and syncs their JSON payloads into Grafana.
</details>

---

## Summary

- **Intentional layout:** Lead with RED metrics for user impact, followed by USE metrics for resource bottlenecks.
- **Dynamic queries:** Use `$__rate_interval` and chained template variables (`On variable value change`) for responsive exploration.
- **Unified pane of glass:** Query Prometheus, Loki, and Tempo together via `trace_id` links and exemplars.
- **Dashboards-as-Code:** Store dashboard JSON in Git and deploy via labeled `ConfigMaps` and the Grafana sidecar.
- **Next:** Move to [04 - Logging and Log Aggregation with Loki](../04-logging-and-log-aggregation-loki/README.md) to ingest and query structured logs with LogQL.

---

## Next

Continue to [04 - Logging and Log Aggregation with Loki](../04-logging-and-log-aggregation-loki/README.md) to add the second pillar of observability: indexing structured logs with Grafana Loki and querying error streams using LogQL.
