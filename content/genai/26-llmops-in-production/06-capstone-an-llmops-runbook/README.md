# Capstone: An LLMOps Runbook

**Track 26: LLMOps in Production · Lesson 7 of 7** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **An LLMOps runbook connects all six operational controls into one executable contract.** Versioning, offline gates, staged canaries, cost budgets, slice monitoring, and incident response only work when wired together.
> 2. **Write the release process as a checklist with hard stop conditions.** Every PR must produce an immutable bundle fingerprint, pass Tier 1/2 offline gates, and ramp `1% -> 5% -> 25% -> 100%` with sticky routing.
> 3. **Pair every alert with an explicit owner and action.** An alert without a runbook step ("if `exports` NegFB > 10%, inspect cluster and revert or patch") is just noise.
> 4. **Practice mock incidents before a real outage.** Running tabletop drills verifies that rollback flags, fallback models, and budget throttles actually work under pressure.
> 5. **Every incident closes the loop.** Postmortems feed sanitized failure traces back into the CI regression set so the runbook gets stronger over time.

> [!key]
> A production LLMOps runbook is not a static wiki page—it is a concrete, tested operating loop linking release manifests, CI gates, canary rollbacks, cost caps, slice alerts, and incident drills.

<!-- play: genai-api-bucket -->

## Why this matters

Individual tools—a prompt repo, a dashboard, a cache, a Slack alert—do not keep an LLM service reliable on their own. During a 2:00 AM incident or a high-stakes model upgrade, engineers need a single, unambiguous playbook that answers: how do we **write the release process**, how do we **write the monitoring and alert plan**, and what happens when we **walk through a mock incident**?

This capstone brings all six previous lessons together into a unified LLMOps runbook and an end-to-end Python drill you can adapt directly for your own team.

---

## How it works

The complete LLMOps lifecycle forms a closed loop from commit to production telemetry and back to CI:

```mermaid
flowchart LR
    VER["00: Immutable Bundle (prompt + model + index)"] --> GATE["01: CI Release Gate (overall, slices, P0 safety)"]
    GATE -->|"PASS"| CAN["02: Canary Ramp (1% -> 5% -> 25% -> 100%)"]
    CAN -->|"Healthy"| PROD["03 & 04: Prod Gateway (Cache, Router, Budget, Slice Monitor)"]
    CAN -->|"Error > 2%"| RB["05: Auto-Rollback + Incident Drill"]
    PROD -->|"Drift / Burn Alert"| RB
    RB -->|"Sanitized Failure Trace"| GATE
```

### Escalation & Incident Command Flow

When an alert fires, the runbook routes responders through a fixed mitigation-first sequence rather than ad-hoc debugging:

```mermaid
flowchart TD
    ALT["Alert Fires (SEV-1 or SEV-2)"] --> IC["Assign Incident Commander + Open Channel"]
    IC --> REL{"Deploy in Last 60m?"}
    REL -->|"Yes"| RB["Flip Canary / Feature Flag to 0%"]
    REL -->|"No"| UP{"Upstream 429/5xx or Budget Spike?"}
    UP -->|"Upstream"| CB["Trip Circuit Breaker -> Fallback Model"]
    UP -->|"Budget >= 90%"| TH["Throttle Complex Routes to Small Model"]
    RB --> VER["Verify Burn Rate < 2x for 10m"]
    CB --> VER
    TH --> VER
    VER --> PM["Blameless Postmortem -> Sanitized CI Eval Case"]
```

### 1. The Release Process (Template)

1. **Bundle:** Tag manifest `vX.Y.Z` with pinned `model_id`, `prompt_template`, `output_schema`, `decoding_params`, and `index_snapshot_id`; record its `12`-char SHA-256 fingerprint.
2. **Offline Gate:** Run Tier 1 (`0` P0 safety/schema failures) and Tier 2 (`500+` case regression set: overall delta $\ge -1.0\%$, every slice $\ge -2.0\%$, `p95 <= 1,800 ms`, `cost <= $4.50 / 1k`).
3. **Canary Ramp:** Deploy via sticky `tenant_id` hash at `1%` (`15` min) -> `5%` (`30` min) -> `25%` (`60` min) -> `100%`. Auto-rollback if `canary_requests >= 20` and `error_rate > 2.0%`.

### 2. Mock Incident Walkthrough

- **02:00 UTC:** `v2.1.0` (`72925948889d`) passes offline gates (`+1.4%` overall, `0` safety failures, `1,280 ms` p95) and enters `5%` canary.
- **02:12 UTC:** Canary `err_rate` hits `3.2%` across `80` samples (above `2.0%` limit) due to an edge-case tool timeout in production; automated rollback reverts canary weight to `0%`.
- **02:18 UTC:** Simultaneously, a retry burst pushes daily spend to `$46.50 / $50.00` (`93%`); budget guard throttles non-critical routes to the small model (`THROTTLE_TO_SMALL`).
- **09:00 UTC:** Postmortem promotes the anonymized timeout trace into the CI regression set and adds a per-tool timeout assertion.

---

## Structured Comparison Matrix: Master Monitoring & Alert Plan

| Signal | Window | Threshold | Severity | Owner | Immediate Runbook Action |
|---|---|---|---|---|---|
| **SLO Error-Budget Burn (`99.5%`)** | `1h` & `5m` | `>= 14.4x` (`7.2%` err) | **SEV-1** | Primary On-Call (IC) | Rollback active canary; open circuit breaker to fallback model |
| **Schema / JSON Failure Rate** | `5m` | `> 2.0%` (min `N=20`) | **SEV-1** | Primary On-Call | Rollback manifest via gateway flag; inspect malformed output sample |
| **Slice Negative Feedback** | `1h` | `> 10.0%` (min `N=30`) | **SEV-2** | Slice / Feature Owner | Scrub & cluster failing `trace_id`s; hotfix or disable affected tool |
| **Daily Cost Budget (Soft)** | Rolling `24h` | `>= 90%` of daily cap | **Warn** | Platform / FinOps | `THROTTLE_TO_SMALL` on complex routes; pause batch eval jobs |
| **Daily Cost Budget (Hard)** | Rolling `24h` | `>= 100%` of daily cap | **SEV-2** | Platform Owner | `HARD_CAP_SHED` non-critical traffic; serve cached FAQ responses |
| **Canary vs. Stable Ratio** | `15m` soak | `> 2.5x` stable (min `N=20`) | **Auto** | Rollout Controller | Automatic config flip `canary_pct = 0%` + Slack notification |

---

## Constructed Engineering Scenario (Hypothetical Failure)

> [!NOTE]
> **Hypothetical Game-Day Drill: Compounding Canary Failure & Spend Spike**
>
> **Context:** During a scheduled 02:00 UTC game-day drill on a service handling `100` req/min (`$50.00/day` budget), `v2.1.0` (`72925948889d`) passes offline evals (`+1.4%` overall, `+0.5%` min slice, `1,280 ms` p95) and advances to `5%` canary.
>
> **What happens in the drill:**
> 1. An unmocked third-party shipping API times out after `4s` on `3.2%` of `5%` canary requests (`~2.5` errors out of `80` samples in `16` minutes). Because the client retries `3` times before failing, each failing request burns `4x` tokens.
> 2. At `80` canary samples, `err_rate = 3.2% > 2.0%` trips the rollout controller, automatically reverting `canary_pct = 0%` without human intervention.
> 3. Simultaneously, a simulated retry storm pushes daily spend to `$46.50 / $50.00` (`93%`). The `BudgetGuard` flips to `THROTTLE_TO_SMALL`, cutting per-request cost by `~19x` and keeping the service online until the UTC day resets.
>
> **Drill Outcome:** Total user-facing errors capped at `~3` requests (`< 0.2%` of traffic during the window), `$0` budget overrun, and a concrete action item to add a `2s` tool timeout + mock timeout test case to Tier 1 CI gates.

---

## Build it step by step

This pure-Python standard-library runbook engine wires all four operational controls—`Bundle`, `GateResult`, canary rollback, and `BudgetGuard`—into `run_drill` and verifies three scenarios:
- **Drill A:** Offline gate passes, `5%` canary trips `ROLLBACK` (`3.2% > 2.0%`), and `93%` budget triggers `THROTTLE_TO_SMALL`.
- **Drill B:** Offline gate blocks on a `-5.0%` slice regression (`NOT_DEPLOYED`), proving bad releases never reach production.
- **Drill C:** Healthy release promotes cleanly at `25%` with `44%` budget used.

```python
import hashlib
import json
from dataclasses import dataclass, asdict


@dataclass(frozen=True)
class Bundle:
    version: str
    model_id: str
    prompt_sha: str
    index_snapshot: str
    temperature: float = 0.0

    def fingerprint(self) -> str:
        raw = json.dumps(asdict(self), sort_keys=True, separators=(",", ":"))
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:12]


@dataclass(frozen=True)
class GateResult:
    pass_rate_delta: float
    min_slice_delta: float
    safety_failures: int
    p95_ms: float
    cost_per_1k: float

    def passes(self) -> bool:
        return (
            self.safety_failures == 0
            and self.pass_rate_delta >= -0.01
            and self.min_slice_delta >= -0.02
            and self.p95_ms <= 1800
            and self.cost_per_1k <= 4.50
        )


def run_drill(
    bundle: Bundle,
    gate: GateResult,
    canary_stage_pct: int,
    canary_err_rate: float,
    canary_samples: int,
    daily_spent_usd: float,
    daily_limit_usd: float,
) -> dict:
    fp = bundle.fingerprint()
    gate_ok = gate.passes()
    rollback = gate_ok and canary_samples >= 20 and canary_err_rate > 0.020
    budget_pct = daily_spent_usd / daily_limit_usd

    if budget_pct >= 1.0:
        budget_action = "HARD_CAP_SHED"
    elif budget_pct >= 0.90:
        budget_action = "THROTTLE_TO_SMALL"
    else:
        budget_action = "OK"

    return {
        "version": bundle.version,
        "bundle_id": fp,
        "gate": "PASS" if gate_ok else "BLOCK",
        "canary_action": "NOT_DEPLOYED" if not gate_ok else ("ROLLBACK" if rollback else "PROMOTE"),
        "budget_pct": budget_pct,
        "budget_action": budget_action,
    }


def run_tests() -> None:
    b = Bundle("2.1.0", "gpt-4o-mini-2024-07-18", "a9f31c", "kb-2026-12-15")

    # Scenario A: Offline gate passes, canary fails at 5%, budget at 93%
    res_a = run_drill(
        bundle=b,
        gate=GateResult(pass_rate_delta=0.014, min_slice_delta=0.005, safety_failures=0, p95_ms=1280, cost_per_1k=3.40),
        canary_stage_pct=5,
        canary_err_rate=0.032,
        canary_samples=80,
        daily_spent_usd=46.50,
        daily_limit_usd=50.00,
    )
    assert res_a["gate"] == "PASS"
    assert res_a["canary_action"] == "ROLLBACK"
    assert res_a["budget_action"] == "THROTTLE_TO_SMALL"

    # Scenario B: Gate blocks on slice regression -> never reaches canary
    res_b = run_drill(
        bundle=b,
        gate=GateResult(pass_rate_delta=0.010, min_slice_delta=-0.050, safety_failures=0, p95_ms=1280, cost_per_1k=3.40),
        canary_stage_pct=5,
        canary_err_rate=0.005,
        canary_samples=80,
        daily_spent_usd=20.00,
        daily_limit_usd=50.00,
    )
    assert res_b["gate"] == "BLOCK"
    assert res_b["canary_action"] == "NOT_DEPLOYED"
    assert res_b["budget_action"] == "OK"

    # Scenario C: Healthy promotion
    res_c = run_drill(
        bundle=b,
        gate=GateResult(pass_rate_delta=0.014, min_slice_delta=0.005, safety_failures=0, p95_ms=1280, cost_per_1k=3.40),
        canary_stage_pct=25,
        canary_err_rate=0.006,
        canary_samples=400,
        daily_spent_usd=22.00,
        daily_limit_usd=50.00,
    )
    assert res_c["gate"] == "PASS"
    assert res_c["canary_action"] == "PROMOTE"
    assert res_c["budget_action"] == "OK"

    for name, r in [("Drill A (canary rollback + 93% budget)", res_a), ("Drill B (gate block)", res_b), ("Drill C (healthy promote)", res_c)]:
        print(f"{name}: bundle={r['version']}({r['bundle_id']}) gate={r['gate']} canary={r['canary_action']} budget={r['budget_pct']:.0%}({r['budget_action']})")
    print("All assertions passed!")


if __name__ == "__main__":
    run_tests()
```

**Observed output:**

```text
Drill A (canary rollback + 93% budget): bundle=2.1.0(72925948889d) gate=PASS canary=ROLLBACK budget=93%(THROTTLE_TO_SMALL)
Drill B (gate block): bundle=2.1.0(72925948889d) gate=BLOCK canary=NOT_DEPLOYED budget=40%(OK)
Drill C (healthy promote): bundle=2.1.0(72925948889d) gate=PASS canary=PROMOTE budget=44%(OK)
All assertions passed!
```

Even when `v2.1.0` passed offline evals in Drill A, the canary check caught the `3.2%` live error rate at `5%` traffic and the cost guard throttled spend at `93%`—while Drill B proved that a `-5.0%` slice regression never even reaches canary.

### Walkthrough of the End-to-End Runbook Engine

Each stage in `run_drill` enforces a distinct layer of defense in depth:
- **Content-addressed `Bundle`**: Hashes `(version, model_id, prompt_sha, index_snapshot, temperature)` via canonical JSON (`sort_keys=True, separators=(",", ":")`) into a deterministic `12`-character `bundle_id` (`72925948889d`).
- **Multi-dimensional `GateResult.passes()`**: Requires `0` safety failures, overall delta `>= -0.01`, minimum slice delta `>= -0.02`, `p95_ms <= 1800`, and `cost_per_1k <= 4.50`. If any check fails (as in Drill B), `canary_action` is `"NOT_DEPLOYED"`.
- **Sample-guarded canary check**: Only triggers `"ROLLBACK"` when `gate_ok` is true, `canary_samples >= 20`, and `canary_err_rate > 0.020`—preventing premature rollbacks on tiny sample counts.
- **Independent `BudgetGuard` check**: Evaluates `daily_spent_usd / daily_limit_usd` independently of canary status (`THROTTLE_TO_SMALL` at `>= 90%`, `HARD_CAP_SHED` at `>= 100%`), ensuring spend spikes are contained even during a rollback.

### Running Quarterly Game-Day Drills

A runbook that has never been executed under simulated pressure is wishful thinking. Run a `45`-minute game-day drill once per quarter:
1. **Inject one realistic fault in staging (or shadow prod):** Simulate an upstream `429` storm, a `5%` schema regression in a canary bundle, or a `92%` daily budget spike.
2. **Time the response against your SLO:** Measure **Time to Detect (TTD)** (alert fires within `5` minutes) and **Time to Mitigate (TTM)** (canary rolled back or circuit breaker opened within `10` minutes).
3. **Verify the unglamorous details:** Confirm that fallback provider API keys are not expired, that `canary_pct = 0%` actually drains in-flight connections cleanly, and that the postmortem template links directly to the CI regression dataset PR.

### Production-Readiness Sign-Off Checklist (Pre-Launch)

Before promoting any new LLM feature or assistant to `100%` general availability, confirm all six Track 26 controls are verified in staging:
1. **Versioning (`00`):** Every request logs `trace_id`, `release_fingerprint`, `model_id` (no floating aliases), and `index_snapshot_id`.
2. **Release Gates (`01`):** Tier 1 deterministic checks (`0` P0 safety/schema failures) and Tier 2 per-slice floors run automatically on every PR.
3. **Canary & Rollback (`02`):** Sticky `tenant_id` routing and a `< 5`-second config-flag rollback (`canary_pct = 0%`) are tested end-to-end.
4. **Cost Controls (`03`):** Static prompt prefixes come first, response cache keys include `release_fingerprint`, and `90%` / `100%` `BudgetGuard` limits are active.
5. **Quality Monitoring (`04`):** Per-slice alerts (`NegFB%`, `SchemaErr%`) and PII-scrubbed failure clustering feed weekly CI dataset updates.
6. **Incident Response (`05`):** Multi-window burn-rate paging (`14.4x` SEV-1) and a tested `CircuitBreaker` fallback model are live.

---

## Common mistakes and debugging

- **Writing a runbook once and never testing it:** Untested rollback flags, stale dashboards, and expired fallback API keys fail during real outages. Schedule quarterly game-day drills.
- **Alert fatigue from noisy thresholds:** Paging on-call for `1` error at `1%` traffic or `5%` daily budget variance causes engineers to mute alerts. Require minimum sample sizes and action-mapped thresholds.
- **Disconnecting the postmortem from CI:** If incident findings stay in a Google Doc instead of becoming a new eval case or gate check, the same regression will recur within months.
- **Leaving fallback models untested for months:** If your primary provider goes down and your backup provider's API key expired or its prompt format drifted, your fallback fails at the worst possible moment. Run a weekly synthetic probe against every fallback route.

---

## Interview practice

1. **You are asked to design the LLMOps production readiness checklist for a new customer-facing RAG assistant. What are the 5 non-negotiable items before launch?**
   <details>
   <summary>Model Answer</summary>

   (1) Immutable release manifest (prompt, schema, pinned model snapshot, decoding params, index snapshot) logged with every `trace_id`; (2) CI release gate with P0 safety/schema checks and per-slice regression floors; (3) Staged canary rollout with sticky routing and one-click config rollback; (4) Cost controls (prefix/response caching, small-model routing, and 90%/100% spend caps); (5) Slice-level quality + SLO burn-rate alerts paired with a tested fallback model and incident runbook.
   </details>

2. **Why did a release that passed a 500-case offline eval still trigger a canary rollback in production?**
   <details>
   <summary>Model Answer</summary>

   Offline evals approximate historical traffic, whereas live traffic includes unseen user phrasing, real-time upstream latency/timeouts, multi-turn state, and third-party tool failures. That is exactly why staged canaries (`1% -> 5% -> 25% -> 100%`) and automated rollback exist as a second line of defense.
   </details>

3. **How do you measure whether your LLMOps platform is actually improving over time?**
   <details>
   <summary>Model Answer</summary>

   Track DORA-style and AI-specific operational metrics: deployment frequency, change failure rate (`%` of releases rolled back in canary), Mean Time to Mitigate (MTTM) during incidents, `%` of production failures promoted to CI regression tests, and unit cost per successful user task.
   </details>

4. **If your team has limited engineering bandwidth, in what order should you implement the Track 26 controls?**
   <details>
   <summary>Model Answer</summary>

   Start with (1) immutable release manifests + trace logging so you can see what's running, (2) a minimal Tier 1/2 CI gate + config-flag rollback so you can ship and revert safely, (3) budget caps + `max_steps` limits so you cannot burn runaway spend, and then layer on semantic caching, complexity routing, and async LLM-judge monitoring as traffic scales.
   </details>

5. **Why should a game-day drill test *compounding* failures (e.g., canary error + budget spike) instead of one failure at a time?**
   <details>
   <summary>Model Answer</summary>

   In real production outages, failures cascade: a slow upstream tool causes retries, retries spike token spend, and budget throttling interacts with canary routing. Testing compound scenarios uncovers conflicting rules (like a budget downgrade accidentally routing canary traffic to an un-evaluated model).
   </details>

6. **How do you keep an LLMOps runbook from going stale as the codebase evolves?**
   <details>
   <summary>Model Answer</summary>

   Keep the runbook in the same Git repository as the service, link alert definitions directly to runbook sections via CI checks, and require updating the runbook as part of the PR checklist whenever a new model, tool, or slice is added.
   </details>

7. **During a compound incident where both canary errors and daily spend spike simultaneously, what order should your runbook execute mitigations?**
   <details>
   <summary>Model Answer</summary>

   First, flip `canary_pct = 0%` to stop the faulty release's errors and any associated retry loops; second, pause non-critical batch jobs and let `BudgetGuard` throttle complex routes to the small model (`THROTTLE_TO_SMALL`); third, if upstream `429`s persist on stable traffic, open the circuit breaker to the fallback model and post an incident status update.
   </details>

---

> [!cheatsheet] LLMOps Runbook — Master Cheat Sheet
> - **00 Versioning:** Immutable bundle `(prompt, schema, model_snapshot, params, index)` -> `sha256[:12]`
> - **01 Gates:** Tier 1 deterministic (`0` safety/schema) + Tier 2 slices (`>= -2%`) + latency/cost ceilings
> - **02 Rollouts:** Sticky `tenant_id` hash -> `1% -> 5% -> 25% -> 100%` -> instant flag rollback
> - **03 Costs:** Response cache + prefix layout + complexity router + `90%` soft downgrade / `100%` cap
> - **04 Monitoring:** Implicit + explicit + sampled judge by slice -> promote sanitized failures to CI
> - **05 Incidents:** SLO burn-rate paging + circuit breaker fallback + blameless postmortem

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Capstone: An LLMOps Runbook Quiz](/practice/quiz/genai-26-06-capstone-an-llmops-runbook/).

<details>
<summary><strong>1. Why must every alert in a monitoring plan map to a concrete runbook action and owner?</strong></summary>

Alerts without a clear owner and mitigation step cause confusion during outages and lead to alert fatigue.
</details>

<details>
<summary><strong>2. In the mock incident walkthrough, why did <code>v2.1.0</code> reach canary despite passing offline gates?</strong></summary>

Offline evals cannot replicate live production dependencies like real-time tool timeouts or unseen traffic distributions; defense in depth uses canaries to catch what offline evals miss.
</details>

<details>
<summary><strong>3. What action does the cost budget guard take at 90% of daily spend?</strong></summary>

It gracefully throttles/downgrades eligible requests to a smaller, cheaper model (`THROTTLE_TO_SMALL`) instead of immediately failing all requests.
</details>

<details>
<summary><strong>4. Why should teams run periodic mock incident drills (game days)?</strong></summary>

To verify that rollback flags, fallback model credentials, circuit breakers, and alert routing actually work before a real SEV-1 outage.
</details>

<details>
<summary><strong>5. How does the LLMOps loop close after an incident is resolved?</strong></summary>

The sanitized failing production trace is promoted into the CI regression set and a gate or guardrail is added so the failure cannot reoccur silently.
</details>

<details>
<summary><strong>6. Which Track 26 artifact ties a live production error back to the exact prompt, model, and index that produced it?</strong></summary>

The immutable release manifest fingerprint logged alongside `trace_id`.
</details>

---

## References

- [Google SRE Book: Managing Incidents](https://sre.google/sre-book/managing-incidents/) — roles, communication cadence, and runbook execution.
- [Google SRE Workbook: Production Readiness Review](https://sre.google/workbook/production-readiness/) — launch checklists, SLOs, and operational handoff.
- [OpenTelemetry GenAI Semantic Conventions](https://opentelemetry.io/docs/specs/semconv/gen-ai/) — end-to-end observability across prompts, models, and tools.

---

## Summary

You have completed Track 26 (**LLMOps in Production**) by assembling an end-to-end runbook that connects immutable versioning, multi-slice CI gates, sticky canary rollouts, cost controls, slice-level quality monitoring, and incident response into one resilient operational loop.

---

Previous: [Incident Response for LLM Applications](../05-incident-response-for-llm-applications/README.md) · Track overview: [Track: LLMOps in Production](../README.md)
