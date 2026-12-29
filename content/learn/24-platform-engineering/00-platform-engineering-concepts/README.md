# Platform Engineering Concepts and the Paved Road

<!-- hero: hld -->
**Track 24: Platform Engineering · Lesson 1 of 9** · Prerequisites: Networking (`learn/05-azure-networking`), AKS (`learn/07-aks`), Terraform (`learn/09-terraform-on-azure`), CI/CD (`learn/10-cicd-and-gitops`), SRE (`learn/20-sre-practices`)

> [!sixty]
> 1. **Treat the Internal Developer Platform (IDP) as a product.** Its customers are internal application engineers; it needs product discovery, a roadmap, versioning, and adoption metrics—not a Jira ticket queue.
> 2. **Build a paved road, not a mandated wall.** Win adoption by making the golden path the path of least resistance for ~80% of services, while providing an explicit off-ramp for genuine edge cases.
> 3. **Replace ticket-ops with self-service.** If a platform team runs Terraform applies manually for every request, it is a service desk with a nicer name, not a platform.
> 4. **Measure Developer Experience (DX) quantitatively.** Track time-to-first-deploy (TTFD), commit-to-prod lead time, self-service rate, and shadow-infra rate.
> 5. **Platform engineering sits above infra, DevOps, and SRE.** It packages those underlying capabilities into reusable abstractions that eliminate extraneous cognitive load.

> [!TIP]
> **The Golden Rule of Platform Engineering:** Treat your **Internal Developer Platform (IDP) as a product** and your **internal developers as customers**—win adoption by making the **paved road** the path of least resistance rather than a mandated wall, provide an explicit **off-ramp** for genuine edge cases, and eliminate **extraneous cognitive load** instead of building a ticket-ops service desk with a shiny UI.

---

## Roadmap

You have built every layer of a modern cloud stack by hand—from VNets and AKS to GitOps, security, and SLOs. Platform engineering is the mindset shift from operating that stack yourself to packaging it into a self-service product that other engineers actually want to use.

After this lecture you will be able to:
- Distinguish platform engineering from ticket-ops service desks, DevOps culture, SRE, and raw infrastructure engineering.
- Apply platform-as-a-product thinking (customer discovery, roadmaps, adoption metrics, deprecation) to internal tooling.
- Design a paved road / golden path for the 80% common case with an explicit off-ramp for the 20% edge cases.
- Measure Developer Experience (DX) using time-to-first-deploy, self-service rate, and shadow-service detection.

> [!key]
> Treat your Internal Developer Platform as a product and developers as customers—win adoption with a self-service paved road that removes cognitive load while leaving an explicit off-ramp for edge cases.

<!-- play: learn-container-scale-lab -->

---

## Why This Matters

You just spent 23 tracks learning to build a modern cloud platform *by hand* — and that is precisely the problem platform engineering exists to solve. No application developer at a real company can hold Terraform, GitOps, OPA, OTel, SLOs, landing zones, and Entra workload identity in their head at once, and if every team has to reassemble all of it from scratch for every new service, the organization drowns in inconsistency and toil. A platform team's job is to take everything you now know and turn it into a **paved road**: an opinionated, self-service default path that other engineers travel without needing to understand every layer underneath. This module is the mindset shift — from "I can build this stack" to "I build the *product* that lets others build on this stack without me."

---

## 1. Architectural Mental Model: Platform-as-a-Product & The Paved Road

Platform engineering sits *above* infrastructure engineering, DevOps culture, and SRE reliability practices, packaging raw cloud and delivery capabilities into a self-service product that serves internal engineering teams:

**Step 1: Capabilities Into the Internal Developer Platform**

```mermaid
flowchart TD
    Foundations["Underlying Capabilities (Tracks 05-20)\nInfra (VNets, AKS, TF) | DevOps (CI/GitOps) | SRE (SLOs)"]
    Road["Paved Road / Golden Path\n(80% Self-Service)"]
    DX["DX & Adoption Telemetry\n(TTFD, Lead Time, Tickets)"]

    Foundations --> Road --> DX
```

**Step 2: Customer Adoption & Off-Ramp**

```mermaid
flowchart LR
    AppTeamA["Product Team A\n(80% Common Case)"] -->|Self-serves| Road["Paved Road\n(Golden Path)"]
    AppTeamB["ML / Stateful Team B\n(20% Edge Cases)"] -->|Forks bespoke| OffRamp["Explicit Off-Ramp\n(Team-Owned)"]
```

### What a platform team actually does — and what it does not

A platform team builds and operates an **internal developer platform (IDP)**: the tooling, templates, automation, and defaults that other engineering teams use to ship and run software. Concretely, it owns the answer to questions like "how does a new service get a CI/CD pipeline, a Kubernetes namespace, an SLO, and a cost tag?" — and it makes that answer a *self-service action* rather than a ticket to a human. Crucially, a platform team's customers are **other engineers inside the same company**, not end users. That single fact reframes everything: the deliverable is not a feature users click, it's a *capability other teams build on*.

What it is *not*: it is not a rebranded ops team that runs everyone's infrastructure for them (that's the "ticket ops" model platform engineering replaces), and it is not a gatekeeper that reviews every change (that's the bottleneck it removes). The distinction from a traditional DevOps or SRE team is real and we return to it below. If you ever catch a "platform team" doing manual provisioning on behalf of app teams for every request, they've built a service desk, not a platform.

### The paved road / golden path

The central metaphor of the discipline is the **paved road** (also called the **golden path**): the single, opinionated, well-supported way to do a common thing, made so easy and so good that teams *choose* it over rolling their own. A golden path for "create a new service" might scaffold the repo, wire up the CI pipeline from [track 10](../../10-cicd-and-gitops/README.md), register a GitOps Application, provision a namespace via the Terraform module from [track 09](../../09-terraform-on-azure/README.md), attach vulnerability scanning from [track 11](../../11-security-deep-dive/README.md), and pre-instrument OpenTelemetry from [track 12](../../12-observability-deep-dive/README.md) — all by default, without the developer assembling any of it.

The word "paved" matters: the road is not a *wall*. Teams with genuinely unusual needs can still go off-road (build something bespoke), but they take on the maintenance burden themselves and lose the platform's support. The paved road wins adoption by being the *path of least resistance*, not by being mandated. A golden path you have to force people onto is a sign the path isn't actually good yet — which is a product problem, and we cover measuring it in [module 07](../07-platform-adoption-and-measuring-success/README.md).

### Platform-as-a-product thinking

The defining mental model of modern platform engineering is that **the platform is a product and its developers are your customers**. This is not a cute framing — it changes how you work. Products have a roadmap, not a ticket queue. Products have users you interview, not requesters you serve. Products have adoption metrics, versioning, deprecation policies, changelogs, and docs. Products can *fail in the market*: you can build a beautiful platform nobody uses, which is the single most common failure mode in the field ("build it and they won't come").

Treating the platform as a product means you do product discovery — you find out what app teams actually struggle with before building — and you measure success by *adoption and developer outcomes*, not by how much infrastructure you shipped. It also means the platform has its own reliability obligations: if the scaffolder or the CI templates are down, dozens of teams are blocked, so the platform needs its own SLOs. That's a direct application of [track 20](../../20-sre-practices/README.md)'s SRE discipline, turned inward, and it's the whole of [module 05](../05-platform-observability-and-slos/README.md).

### Developer experience (DX) as a first-class metric

Because developers are the customers, **developer experience is the product's core quality metric** — and platform engineering insists on *measuring* it rather than intuiting it. Concrete DX signals include: time-to-first-deploy for a brand-new engineer, lead time from commit to production (the DORA metric you met around CI/CD in [track 10](../../10-cicd-and-gitops/README.md)), how many steps and how much context a developer needs to create a new service, and how often they have to file a ticket to a human versus self-serving. A platform that technically works but makes developers fight it every day has failed as a product even if every component is green.

DX is not the same as "make everything one click." Sometimes the best DX is a sensible default that a developer can override; sometimes it's a clear error message instead of a cryptic stack trace (a graceful-rejection UX, which you'll build in [module 03](../03-self-service-infrastructure-provisioning/README.md)). The skill is treating friction as a bug to be found and fixed, the same way [track 20](../../20-sre-practices/README.md) treats toil — and [module 07](../07-platform-adoption-and-measuring-success/README.md) turns DX into numbers you track over time.

### How this differs from "just DevOps" or "just infra"

Platform engineering is often confused with DevOps, SRE, or infrastructure, and the distinctions are worth getting precise because they shape what you build. **DevOps** is a *culture and set of practices* (breaking down the dev/ops wall, automating delivery) — it's a "how you work," not a team you can point at. **SRE** ([track 20](../../20-sre-practices/README.md)) is a specific discipline for *operating services reliably* with SLOs and error budgets. **Infrastructure / cloud engineering** is about *building the underlying resources* — the VNets, clusters, and Terraform of tracks [05](../../05-azure-networking/README.md), [07](../../07-aks/README.md), and [09](../../09-terraform-on-azure/README.md).

Platform engineering *sits on top of all three* and adds the missing piece: it packages DevOps practices, SRE discipline, and infrastructure into a **self-service product with an abstraction layer** so that app teams get the benefit without the expertise. The tell is self-service and product thinking: a DevOps engineer might build one team a great pipeline; a platform engineer builds the *template* that lets a hundred teams build their own great pipeline without asking. When people say platform engineering is "DevOps done at scale with a product mindset," this is what they mean — and everything in tracks 02-23 becomes raw material for that product.

> [!model]
> Think of a **paved road** vs. a **ticket-ops service desk** vs. a **mandated wall**: a service desk makes every driver hire a chauffeur (Jira ticket) to cross town; a mandated wall forces tanks and bicycles onto the exact same single lane; a paved road builds a fast, well-lit highway that 80% of cars choose willingly while off-road vehicles can take the dirt trail and maintain their own tires.

> [!pitfall]
> **Building an IDP in isolation for a year without developer discovery.** The #1 failure mode in platform engineering is "build it and they won't come": shipping technically impressive abstractions that solve the platform team's guesses rather than app teams' actual friction, resulting in single-digit adoption.

---

## 2. Taxonomic Comparison & Command Reference

### Platform Engineering vs. Adjacent Disciplines

| Dimension | Infrastructure Engineering | DevOps | SRE ([Track 20](../../20-sre-practices/README.md)) | Platform Engineering |
| :--- | :--- | :--- | :--- | :--- |
| **Core Nature** | Cloud & network building | Culture and delivery practices | Reliability engineering discipline | Internal product team & IDP |
| **Primary Deliverable** | VNets, AKS clusters, Terraform modules | Automated pipelines & shared ownership | SLOs, error budgets, incident response | Self-service golden paths, portal, APIs |
| **Primary Customer** | Internal infrastructure consumers | Product engineering org | Production reliability & end users | Application developers (internal customers) |
| **Success Signal** | Compliant, scalable cloud foundation | Faster delivery & fewer silos | Meeting SLOs within error budget | Adoption rate, TTFD, reduced ticket toil |
| **Anti-Pattern** | Manual click-ops environments | "DevOps team" as a human ticket queue | Pure firefighting with no toil reduction | Building infra nobody adopts or forcing a wall |

### Operating Models Comparison: Service Desk vs. Wall vs. Paved Road

| Dimension | Ticket-Ops Service Desk | Mandated Platform Wall | Paved Road IDP |
| :--- | :--- | :--- | :--- |
| **How Teams Provision** | File Jira ticket; human runs apply | Mandatory forms; zero bypass permitted | Self-service templates & APIs with guardrails |
| **Edge-Case Handling** | Long custom backlog & delays | Teams build shadow infra in secret | Explicit off-ramp; team owns bespoke maintenance |
| **Adoption Mechanism** | Organizational requirement | Policy enforcement only | Path of least resistance & high DX |
| **Bottleneck Profile** | Scales linearly with human headcount | Friction spikes when needs diverge | Scales sub-linearly via reusable automation |

### Core Vocabulary Reference

| Term | What it means | Where you'll use it |
| :--- | :--- | :--- |
| IDP | Internal Developer Platform — the self-service product a platform team builds | whole track |
| Paved road / golden path | The opinionated, well-supported default way to do a common task | module 01 |
| Platform-as-a-product | Treating the platform as a product with customers, roadmap, and adoption metrics | modules 05, 07 |
| Developer experience (DX) | The measured quality of a developer's interaction with the platform | module 07 |
| Self-service | Developers provision/act without a human in the loop | module 03 |
| Golden-path template | A scaffolding template that emits a fully wired new service | modules 01, 02 |
| Software catalog | The registry of all services/components the platform knows about | module 02 |
| Cognitive load | The total mental burden a developer must carry to ship — platform engineering minimizes it | module 04 |

### Command Reference: Inspecting Platform Raw Material

This is a concepts and vocabulary module — the "commands" here are the terms and mental models you'll apply hands-on from module 01 onward, plus a few `kubectl`/`gh` reads to inspect real platform primitives you already have (nothing new to install — these are things you already have from earlier tracks):

| Command | Flag / part | What it does |
| :--- | :--- | :--- |
| `kubectl get namespaces --show-labels` | `--show-labels` | Lists namespaces with labels — the tenancy unit a platform hands out (module 06) |
| `gh repo list <org> --json name,createdAt` | `--json name,createdAt` | Lists an org's repos as JSON — the inventory a software catalog would ingest |
| `az group list --query "[].tags" -o json` | `--query "[].tags"` | Extracts resource-group tags — the cost-attribution data (track 21) a platform enforces |
| `terraform output -json` | `-json` | Emits module outputs as JSON — how a self-service layer consumes track 09 modules (module 03) |

Flag-by-flag context:
- `kubectl get namespaces --show-labels` — exposes tenancy metadata labels (`team`, `env`, `cost-center`) that a platform enforces across shared clusters rather than asking teams to remember namespace conventions.
- `gh repo list <org> --json name,createdAt --limit 20` — produces machine-readable repository inventory so you can audit drift and feed a software catalog (module 02).
- `az group list --query "[].{name:name,tags:tags}" -o json` — surfaces missing or inconsistent cost-attribution tags across subscriptions before a golden path enforces them automatically.
- `terraform output -json` — exports strongly-typed infrastructure coordinates (endpoint URLs, identity IDs) for downstream CI/CD or portal automation without human copy-paste.

---

## 3. Production War Story Post-Mortem: The "Build It and They Won't Come" IDP Launch

| Field | Incident Details |
| :--- | :--- |
| **Severity** | **SEV-2** (Zero Voluntary Platform Adoption & Shadow-Infrastructure Sprawl) |
| **Detection / Resolution Time** | Detected 18 weeks post-launch during quarterly DORA review / Resolved via 6-week product reset |
| **Impact** | Only 2 of 38 teams onboarded to the new IDP; 36 teams stayed on legacy copy-pasted scripts, leaving 60% of production services untagged and missing SLO alerts |

### What Happened

An internal infrastructure group spent nine months building a custom portal and Terraform wrapper without interviewing product teams first. When launched, creating a simple stateless HTTP service required filling a 28-field form, waiting 3 days for manual platform-team review of the generated Terraform PR, and offered no off-ramp for teams needing custom queues. Application engineers quietly cloned an old GitHub Actions workflow instead of fighting the portal.

```mermaid
sequenceDiagram
    participant Dev as App Developer
    participant IDP as Portal + Ticket Queue
    participant Git as Legacy Repo Template

    Dev->>IDP: Submit 28-field New Service form
    IDP-->>Dev: 72h manual ticket; rejects Redis (no off-ramp)
    Note over Dev: Time-to-first-deploy exceeds 4 days
    Dev->>Git: Clone legacy unpatched workflow in 5m
    Note over Dev,Git: Ships without OTel, cost tags, or scan gates
```

### Root Cause Analysis

1. **No product discovery**: The platform team solved infrastructure consistency problems they cared about rather than developers' actual bottleneck (provisioning a service + database in under 30 minutes).
2. **Disguised ticket ops**: Routing every generated PR through a manual platform approval queue kept humans in the critical path, destroying self-service speed.
3. **Wall instead of paved road**: Zero override mechanism or documented off-ramp forced edge-case teams out of the ecosystem entirely.

### The Fix & Architectural Hardening

- Conducted 12 structured customer interviews with product teams to identify the highest-toil path ("new stateless HTTP API") and trimmed developer inputs from 28 fields to 4 (`name`, `owner`, `tier`, `exposure`).
- Replaced manual platform PR approvals for standard dev/staging namespaces with automated policy gates (`conftest` + OPA), cutting time-to-first-deploy from 4 days to 14 minutes.
- Published an explicit off-ramp policy and began tracking weekly active golden-path deployments and voluntary adoption rate as top-level platform KPIs.

---

## 4. Multi-Language Production Implementation: Paved Road Adoption & DX Telemetry Evaluator

These four production implementations evaluate service onboarding telemetry—computing self-service rate, median time-to-first-deploy (TTFD), ticket-ops drag, and whether a service is cleanly on the paved road, using an explicit off-ramp, or operating as un-tracked shadow infrastructure.

````carousel
```go
package platformdx

import (
	"errors"
	"sort"
)

type OnboardingPath string

const (
	PathPavedRoad OnboardingPath = "paved-road"
	PathOffRamp   OnboardingPath = "off-ramp"
	PathShadow    OnboardingPath = "shadow"
)

type ServiceOnboardingEvent struct {
	ServiceName        string
	Path               OnboardingPath
	HumanTicketCount   int
	TimeToFirstDeployM float64
	HasCostTags        bool
	HasStarterSLO      bool
}

type DXReport struct {
	TotalServices         int
	SelfServiceRate       float64
	PavedRoadAdoptionRate float64
	MedianTTFDMinutes     float64
	ShadowServices        []string
	IsTicketOpsDisguised  bool
}

// EvaluatePlatformDX aggregates customer DX metrics and detects ticket-ops or shadow-infra regressions.
func EvaluatePlatformDX(events []ServiceOnboardingEvent) (*DXReport, error) {
	if len(events) == 0 {
		return nil, errors.New("cannot evaluate DX report from empty onboarding event slice")
	}

	var selfServed, pavedRoad, humanGated int
	var shadow []string
	ttfd := make([]float64, 0, len(events))

	for _, ev := range events {
		ttfd = append(ttfd, ev.TimeToFirstDeployM)
		if ev.HumanTicketCount == 0 {
			selfServed++
		} else {
			humanGated++
		}
		if ev.Path == PathPavedRoad && ev.HasCostTags && ev.HasStarterSLO {
			pavedRoad++
		}
		if ev.Path == PathShadow {
			shadow = append(shadow, ev.ServiceName)
		}
	}

	sort.Float64s(ttfd)
	mid := len(ttfd) / 2
	median := ttfd[mid]
	if len(ttfd)%2 == 0 {
		median = (ttfd[mid-1] + ttfd[mid]) / 2.0
	}

	total := float64(len(events))
	return &DXReport{
		TotalServices:         len(events),
		SelfServiceRate:       float64(selfServed) / total,
		PavedRoadAdoptionRate: float64(pavedRoad) / total,
		MedianTTFDMinutes:     median,
		ShadowServices:        shadow,
		IsTicketOpsDisguised:  float64(humanGated)/total > 0.30,
	}, nil
}
```
<!-- slide -->
```typescript
export type OnboardingPath = "paved-road" | "off-ramp" | "shadow";

export interface ServiceOnboardingEvent {
  serviceName: string;
  path: OnboardingPath;
  humanTicketCount: number;
  timeToFirstDeployMinutes: number;
  hasCostTags: boolean;
  hasStarterSlo: boolean;
}

export interface DxReport {
  totalServices: number;
  selfServiceRate: number;
  pavedRoadAdoptionRate: number;
  medianTtfdMinutes: number;
  shadowServices: string[];
  isTicketOpsDisguised: boolean;
}

export function evaluatePlatformDx(events: ServiceOnboardingEvent[]): DxReport {
  if (events.length === 0) {
    throw new Error("Cannot evaluate DX report without onboarding events");
  }

  let selfServed = 0;
  let pavedRoad = 0;
  let humanGated = 0;
  const shadowServices: string[] = [];
  const durations: number[] = [];

  for (const ev of events) {
    durations.push(ev.timeToFirstDeployMinutes);
    if (ev.humanTicketCount === 0) {
      selfServed += 1;
    } else {
      humanGated += 1;
    }
    if (ev.path === "paved-road" && ev.hasCostTags && ev.hasStarterSlo) {
      pavedRoad += 1;
    }
    if (ev.path === "shadow") {
      shadowServices.push(ev.serviceName);
    }
  }

  durations.sort((a, b) => a - b);
  const mid = Math.floor(durations.length / 2);
  const medianTtfdMinutes =
    durations.length % 2 === 0
      ? (durations[mid - 1] + durations[mid]) / 2
      : durations[mid];

  const total = events.length;
  return {
    totalServices: total,
    selfServiceRate: selfServed / total,
    pavedRoadAdoptionRate: pavedRoad / total,
    medianTtfdMinutes,
    shadowServices,
    isTicketOpsDisguised: humanGated / total > 0.3,
  };
}
```
<!-- slide -->
```python
from dataclasses import dataclass
from statistics import median
from typing import Literal

OnboardingPath = Literal["paved-road", "off-ramp", "shadow"]


@dataclass(frozen=True)
class ServiceOnboardingEvent:
    service_name: str
    path: OnboardingPath
    human_ticket_count: int
    time_to_first_deploy_minutes: float
    has_cost_tags: bool
    has_starter_slo: bool


@dataclass(frozen=True)
class DXReport:
    total_services: int
    self_service_rate: float
    paved_road_adoption_rate: float
    median_ttfd_minutes: float
    shadow_services: list[str]
    is_ticket_ops_disguised: bool


def evaluate_platform_dx(events: list[ServiceOnboardingEvent]) -> DXReport:
    """Compute platform product adoption and detect disguised ticket-ops toil."""
    if not events:
        raise ValueError("Cannot evaluate DX report from an empty event list")

    total = len(events)
    self_served = sum(1 for e in events if e.human_ticket_count == 0)
    human_gated = total - self_served
    paved_road = sum(
        1
        for e in events
        if e.path == "paved-road" and e.has_cost_tags and e.has_starter_slo
    )
    shadow = [e.service_name for e in events if e.path == "shadow"]
    med_ttfd = float(median(e.time_to_first_deploy_minutes for e in events))

    return DXReport(
        total_services=total,
        self_service_rate=self_served / total,
        paved_road_adoption_rate=paved_road / total,
        median_ttfd_minutes=med_ttfd,
        shadow_services=shadow,
        is_ticket_ops_disguised=(human_gated / total) > 0.30,
    )
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;
using System.Linq;

public enum OnboardingPath
{
    PavedRoad,
    OffRamp,
    Shadow
}

public sealed record ServiceOnboardingEvent(
    string ServiceName,
    OnboardingPath Path,
    int HumanTicketCount,
    double TimeToFirstDeployMinutes,
    bool HasCostTags,
    bool HasStarterSlo);

public sealed record DxReport(
    int TotalServices,
    double SelfServiceRate,
    double PavedRoadAdoptionRate,
    double MedianTtfdMinutes,
    IReadOnlyList<string> ShadowServices,
    bool IsTicketOpsDisguised);

public static class PlatformDxEvaluator
{
    public static DxReport Evaluate(IReadOnlyCollection<ServiceOnboardingEvent> events)
    {
        if (events is null || events.Count == 0)
            throw new ArgumentException("At least one onboarding event is required.", nameof(events));

        int total = events.Count;
        int selfServed = events.Count(e => e.HumanTicketCount == 0);
        int humanGated = total - selfServed;
        int pavedRoad = events.Count(e =>
            e.Path == OnboardingPath.PavedRoad && e.HasCostTags && e.HasStarterSlo);
        var shadow = events.Where(e => e.Path == OnboardingPath.Shadow)
                           .Select(e => e.ServiceName)
                           .ToList();

        var sorted = events.Select(e => e.TimeToFirstDeployMinutes).OrderBy(x => x).ToArray();
        int mid = sorted.Length / 2;
        double median = sorted.Length % 2 == 0
            ? (sorted[mid - 1] + sorted[mid]) / 2.0
            : sorted[mid];

        return new DxReport(
            TotalServices: total,
            SelfServiceRate: (double)selfServed / total,
            PavedRoadAdoptionRate: (double)pavedRoad / total,
            MedianTtfdMinutes: median,
            ShadowServices: shadow,
            IsTicketOpsDisguised: (double)humanGated / total > 0.30);
    }
}
```
````

---

## 5. Practical Hands-On Verification CLI Workflows

### Verification Workflows: Auditing Raw Platform Material

Run these read-only commands against your existing cluster, GitHub org, and Azure subscription to observe the inconsistency that a paved road standardizes away:

#### Workflow A: Inspect Kubernetes tenancy labels and repository inventory
```bash
kubectl get namespaces --show-labels
gh repo list <your-org-or-user> --json name,createdAt --limit 20
```

**Expected Output:**
```text
NAME              STATUS   AGE   LABELS
default           Active   14d   kubernetes.io/metadata.name=default
payments-prod     Active   9d    env=prod,kubernetes.io/metadata.name=payments-prod,team=checkout
scratch-dev       Active   3d    kubernetes.io/metadata.name=scratch-dev

[
  { "createdAt": "2026-02-11T09:14:22Z", "name": "payments-api" },
  { "createdAt": "2026-02-19T16:40:05Z", "name": "orders-worker-temp" }
]
```
> Verify: notice how `scratch-dev` lacks `team=` and `env=` tenancy labels compared to `payments-prod`, and repository naming varies without a catalog template.

#### Workflow B: Audit Azure cost tags and Terraform JSON outputs
```bash
az group list --query "[].{name:name,tags:tags}" -o json
terraform output -json
```

**Expected Output:**
```json
[
  {
    "name": "rg-payments-prod",
    "tags": { "cost-center": "cc-402", "service": "payments-api", "team": "checkout" }
  },
  {
    "name": "rg-legacy-test",
    "tags": null
  }
]
```
> Verify: `rg-legacy-test` has `"tags": null`—unattributable cloud spend that a golden path eliminates by enforcing tag injection at provisioning time.

### Hands-on exercises

No new tooling to install — these build the mindset and vocabulary you'll apply from module 01 on. Write your answers down; several are deliberately judgment calls.

1. **Inventory your own reassembly toil.** From memory, list every distinct thing you had to set up by hand across tracks 09-20 to get *one* service to production (Terraform for a namespace, a CI pipeline, a GitOps Application, an image scan, OTel wiring, an SLO, a cost tag, an API gateway route...). Count them. That count is the cognitive load a golden path removes — write the number down; you'll compare against your module 01 golden-path design.

2. **Classify four teams as platform vs. not.** For each, decide whether it's a *platform* team or something else, and say why: (a) a team that runs everyone's Terraform applies from a ticket queue; (b) a team that publishes a scaffolder template every team uses to create services; (c) a team that operates the company's Prometheus and is paged for it; (d) a team that reviews and approves every production deploy. Only one is cleanly a platform team — identify it and name what the others actually are.

3. **Draw the paved road for "new service."** On paper, sketch the golden path for creating a brand-new service at a company. At each step, annotate which earlier track supplies that capability (scaffold → ?, CI → track 10, scan → track 11, and so on). You are drafting module 01's design in miniature.

4. **Find the off-ramp.** For the paved road you just drew, name one realistic team whose needs the default path *won't* fit (e.g. a team needing a stateful database from [track 14](../../14-databases-and-stateful-workloads/README.md), or an event-driven service from [track 15](../../15-messaging-and-event-driven-architecture/README.md)). Decide: do you widen the paved road to include them, or let them go off-road and own it themselves? Write the reasoning — this is a real platform product decision.

5. **Measure a DX baseline.** Estimate, honestly, how long it took *you* to go from "empty repo" to "service running in AKS with CI/CD, monitoring, and an SLO" across the earlier tracks — hours, days? That number is your before-platform time-to-first-deploy. Write down what a golden path would need to shave it to for you to call the platform a success.

6. **Inspect real catalog material.** Run `gh repo list <your-org-or-user> --json name,createdAt --limit 20` and `az group list --query "[].{name:name,tags:tags}" -o json`. Look at the output as a platform would: these are the services and the cost tags a software catalog (module 02) and cost-attribution system (module 06) would ingest. Note how much of it is *inconsistent* — that inconsistency is the problem the platform standardizes away.

7. **Write the elevator pitch.** In three sentences, explain to a skeptical engineering director why the company should fund a platform team, using the toil number from exercise 1 and the DX baseline from exercise 5 — not buzzwords. If you can't make the case with those numbers, you don't yet understand the value proposition.

8. **Diagnose the mindset failure: the platform nobody uses.** A platform team spent a year building a beautiful IDP; six months after launch, only 2 of 40 teams use it and the rest still hand-roll their pipelines. The team insists the platform is technically excellent. Write down: (a) which core concept from this module they violated; (b) at least three concrete things they likely skipped (hint: product discovery, DX measurement, making the road the path of *least* resistance); and (c) what they should have done differently in month one. Then write the *inverse* failure — a team that mandates the platform with no off-ramp and no product thinking — and why that's equally broken. Both extremes fail; the discipline lives in building a product good enough that teams choose it.

### Independent challenge

Drawing on this module and everything you built in tracks 09-20, write a one-page **"platform vision brief"** for a fictional company with ~15 engineering teams who today each hand-roll their own infrastructure, pipelines, and monitoring (inconsistently). Without designing any specific template yet (that's module 01), state in plain language: who the platform's *customers* are and what they struggle with today; what the *first* golden path you'd build would be and why that one first; how you'd know in six months whether the platform succeeded (name 2-3 DX/adoption metrics, not "it works"); and one explicit *non-goal* — something you would deliberately *not* build, to keep the platform focused. The deliverable is the product reasoning, not a tech stack — you're practicing platform-as-a-product thinking before you touch a scaffolder.

<details><summary>Stuck? One hint</summary>

Start from the developers' pain, not from the technology you want to use. The best "first golden path" is almost always the thing *every* team does, does often, and does badly today — which at most companies is "stand up a new service and get it to production." Pick the metric that would prove you removed that pain: time-to-first-deploy for a new service, or the number of teams who adopted the path without being told to. And for the non-goal, remember that a product that tries to serve every edge case on day one serves no one well — naming what you *won't* build is how a platform stays a paved road instead of sprawling into a swamp.

</details>

---

## 6. Common Mistakes & Troubleshooting

- **Building a service desk and calling it a platform.** If app teams file tickets and humans do the provisioning, you have ticket ops, not self-service. The test is: can a developer get the thing *without* waiting on a person?
- **Building infrastructure instead of a product.** Shipping more Terraform, clusters, and dashboards is not the goal; a *product other teams adopt* is. Measure adoption, not output.
- **Skipping product discovery.** Building the golden path you find interesting instead of the one teams actually need is the fastest route to a platform nobody uses. Interview your customers first.
- **Mandating the road instead of paving it.** Forcing adoption hides the fact that the path isn't good enough to be chosen. A good paved road wins on merit.
- **Confusing platform engineering with DevOps or SRE.** They're complementary, not the same. Platform engineering *packages* DevOps practices and SRE discipline into a self-service product; if there's no self-service and no product thinking, it's just DevOps or ops with a new title.
- **Ignoring DX as unmeasurable.** DX absolutely can be measured (time-to-first-deploy, lead time, ticket volume, self-service rate). Treating it as a vibe is how friction accumulates unnoticed.
- **No off-ramp.** A paved road with no way to go off-road becomes a wall, and walls breed shadow platforms. Support the common case beautifully; let the rare case leave, and own its own maintenance.

---

## 7. Operational Validation Checkpoints & Checkpoint Quiz

### Operational Validation Checkpoints

<details><summary><strong>Checkpoint 1: Spotting disguised ticket ops in a "self-service" workflow</strong></summary>

Your company launches a portal form for creating AKS namespaces, yet every submission still creates a Jira ticket that waits 48 hours for a platform engineer to run `terraform apply` from their laptop. Even though there is a UI, **self-service rate is 0%** because humans remain in the provisioning critical path. Replacing the manual apply with an automated GitOps/CI pipeline gated by preventive policy transforms ticket ops into a true platform capability.

</details>

<details><summary><strong>Checkpoint 2: Widen the paved road vs. direct a team to the off-ramp</strong></summary>

An ML research team asks your platform team to add custom GPU node-pool scheduling and bespoke Ray cluster operators into the standard HTTP service golden path before launch. Because only 1 of 20 teams needs GPU Ray clusters, baking it into the primary path bloats cognitive load and delays delivery for the remaining 19 teams. The product decision is to **keep them on the off-ramp**—provide base Azure landing-zone guardrails while letting the ML team own its Ray manifests—and revisit widening the road only if 3+ teams express the same pain.

</details>

<details><summary><strong>Checkpoint 3: Diagnosing shadow pipelines after a platform mandate</strong></summary>

Leadership mandates that all new services use the IDP, yet a `gh repo list` audit shows teams renaming legacy repositories instead of scaffolding new ones. Renaming existing repos is a classic symptom of **forcing an uncompetitive road**—the golden path likely has excessive friction, slow provisioning, or missing overrides. Instead of tightening bans, run customer discovery on the bypassed friction points and measure time-to-first-deploy until the paved road beats copy-pasting legacy repos on speed and convenience.

</details>

### Checkpoint quiz

Write down your answer to each question before expanding it — checking without attempting first is the single easiest way to fool yourself into thinking you've learned this.

<details><summary>Show questions</summary>

1. Who are a platform team's *customers*, and why does that single fact reframe everything the team does?
2. Explain the "paved road" metaphor, including why it's a road and not a wall.
3. What does "platform-as-a-product" change in practice — name three things a product has that a ticket queue doesn't.
4. Name three concrete, measurable developer-experience signals.
5. In one sentence each, distinguish platform engineering from (a) DevOps, (b) SRE, and (c) infrastructure engineering.
6. A platform is technically excellent but only 2 of 40 teams use it. Name the most likely root cause and two things the team probably skipped.
7. Why does a platform need its *own* SLOs, and which earlier track supplies the discipline for that?

</details>

<details><summary>Show answers</summary>

1. Its customers are *other engineers inside the same company*. Because the deliverable is a capability other teams build on (not a feature end users click), success is measured by their adoption and outcomes, you interview them like customers, and you owe them reliability — it turns the work into product work.
2. The paved road is the single opinionated, well-supported default way to do a common task, made so good that teams choose it. It's a road not a wall because teams with genuinely unusual needs can still go off-road and build bespoke — they just own the maintenance and lose platform support. Forcing people onto it signals the road isn't good enough yet.
3. A roadmap (not a ticket queue), users you interview (not requesters you serve), and adoption/DX metrics, versioning, deprecation policy, changelogs, and the ability to *fail in the market* — any three.
4. Time-to-first-deploy for a new engineer/service; lead time from commit to production (a DORA metric); number of steps/tickets to create a new service (self-service rate) — among others.
5. (a) DevOps is a culture/set of practices, not a team. (b) SRE is the discipline of operating services reliably with SLOs/error budgets. (c) Infrastructure engineering builds the underlying resources. Platform engineering sits on all three and packages them into a self-service product with an abstraction layer.
6. Root cause: it wasn't treated as a product — no product discovery, so it solved a problem teams didn't feel, and/or it wasn't the path of least resistance. Likely skipped: interviewing customers first, measuring DX, and making adoption easier than the status quo (plus a migration story).
7. Because if the platform's shared services (scaffolder, CI templates, portal) are down, *every* team on it is blocked — so the platform is a critical service to its customers and needs measured reliability. The discipline comes from [track 20](../../20-sre-practices/README.md) (SRE), applied inward.

</details>

---

> [!cheatsheet] Platform Engineering Concepts — Master Cheat Sheet
> ### 1. Operating Model Distinctions
> - **Platform-as-a-Product**: Self-service IDP, roadmap, user interviews, adoption/DX metrics, platform SLOs.
> - **Ticket-Ops Anti-Pattern**: Human team running `terraform apply` or approving every deploy from Jira.
> - **Paved Road + Off-Ramp**: Opinionated default for ~80% of workloads; documented escape hatch for bespoke needs.
>
> ### 2. Core DX Signals
> - **Time-to-First-Deploy (TTFD)**: Minutes from new repo creation to running in prod with CI/OTel/SLO.
> - **Self-Service Rate**: % of onboardings requiring zero human tickets.
> - **Paved Road Adoption vs. Shadow Rate**: % on golden path vs. hand-rolled shadow infra.
>
> ### 3. Mindset Checklist
> - [ ] Customer discovery interviews completed with product engineers before building abstractions
> - [ ] Explicit off-ramp policy documented for stateful/ML/bespoke edge cases
> - [ ] Automated cost-tag and starter-SLO injection verified on paved road

---

## Interview questions

> [!interview]
> **How is a platform engineering team different from a traditional DevOps or ticket-ops infrastructure team?**  
> A ticket-ops team performs manual provisioning or approvals on behalf of developers, scaling linearly with headcount. A platform team builds a **self-service Internal Developer Platform (IDP)** treated as a product, packaging DevOps, SRE, and cloud infra into reusable paved-road abstractions that app teams consume without filing tickets.

> [!interview]
> **Why should a golden path be a "paved road" rather than a "mandated wall"?**  
> A mandated wall with no escape hatch blocks legitimate edge cases (stateful workloads, specialized GPUs, compliance outliers) and drives teams to build shadow infrastructure in secret. A paved road wins ~80% adoption by being the path of least resistance while offering an explicit off-ramp where teams own bespoke maintenance.

> [!interview]
> **Six months after launching a new IDP, only 2 of 40 teams use it. What went wrong and how do you fix it?**  
> The team skipped **platform-as-a-product** fundamentals: they likely built in isolation without interviewing developers, created high-friction abstractions, or lacked docs and starter defaults. Fix it by shadowing app teams to measure their real time-to-first-deploy friction, fixing the top onboarding bottlenecks, and tracking adoption/DX telemetry iteratively.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Platform Engineering Concepts Quiz](/practice/quiz/learn-plat-00-platform-concepts/).

<details>
<summary><strong>1. Who are the primary customers of a platform engineering team?</strong></summary>

Internal application developers and product engineering teams within the organization.
</details>

<details>
<summary><strong>2. What makes a team that runs everyone's Terraform applies from a Jira queue NOT a platform team?</strong></summary>

That is a ticket-ops service desk—it scales linearly with human headcount instead of providing self-service automation.
</details>

<details>
<summary><strong>3. What does the "explicit off-ramp" represent in a paved-road model?</strong></summary>

The documented escape hatch allowing teams with genuine edge-case requirements (~20%) to build bespoke infrastructure, provided they own its maintenance.
</details>

<details>
<summary><strong>4. Name three concrete Developer Experience (DX) metrics used to evaluate an IDP.</strong></summary>

Time-to-first-deploy (TTFD), commit-to-production lead time, self-service rate (zero human tickets), and paved-road adoption rate.
</details>

<details>
<summary><strong>5. How does platform engineering relate to Infrastructure Engineering, DevOps, and SRE?</strong></summary>

It sits above all three and packages cloud infra, delivery automation, and SRE SLOs into a self-service product with reduced cognitive load.
</details>

<details>
<summary><strong>6. True or False: Treating a platform as a product means the platform itself needs its own SLOs.</strong></summary>

True. If the scaffolder, portal, or shared CI templates go down, dozens of product teams are blocked from shipping.
</details>

---

## Summary

- **Platform-as-a-product** treats internal developers as customers with discovery, roadmaps, and DX telemetry.
- **The paved road** wins adoption by removing extraneous cognitive load for the 80% case, while an **off-ramp** respects the 20% edge cases.
- **Self-service replaces ticket-ops** so platform headcount scales sub-linearly with engineering org growth.
- **Measure DX and adoption** (TTFD, self-service rate, shadow services) to avoid the "build it and they won't come" trap.

---

## 8. Next

[01-designing-a-golden-path](../01-designing-a-golden-path/README.md) — you have the mindset and the product framing; now design the artifact itself. You'll specify exactly what a self-service golden path for a new service *contains*, pulling the Terraform module (track 09), the CI/CD pipeline and GitOps Application (track 10), the security defaults (track 11), and the observability wiring (track 12) into one opinionated default that a developer gets for free.
