# Incident Response for LLM Applications

**Track 26: LLMOps in Production · Lesson 6 of 7** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **LLM incidents have unique failure modes.** Beyond `5xx` outages, expect upstream `429` rate-limit storms, provider latency spikes, retry amplification, silent quality regressions, and prompt-injection/looping-agent spikes.
> 2. **Mitigate first, root-cause second.** Flip the canary off, trip the circuit breaker to a fallback model or cached template, or shed non-critical traffic before debugging prompts.
> 3. **Use error-budget burn rate to page on real user pain.** A `14.4x` burn rate consumes `2%` of a monthly error budget in 1 hour—warranting an immediate SEV-1 page.
> 4. **Retries without jitter and caps turn blips into outages.** Exponential backoff + full jitter + a strict retry budget prevents your own clients from DDoSing a recovering provider.
> 5. **Blameless postmortems must produce concrete guardrails.** Every incident ends with a new regression test, alert threshold, or circuit-breaker rule—never "be more careful."

> [!key]
> Stabilize user impact first via config-driven rollback, circuit breakers, and fallback models; communicate clearly on a fixed cadence; and turn every postmortem into automated gates or limits.

<!-- play: genai-lc-retry -->

## Why this matters

When an LLM provider throttles your API key, a bad prompt ships, or an agent enters an infinite tool-call loop, your on-call engineer has minutes—not hours—to stop the bleeding. Treating LLM incidents like ordinary bugs ("let's tweak the prompt and re-run evals") prolongs outages and burns error budget.

Knowing **what an LLM incident looks like**, **first steps and communication**, and how to run **postmortems** that prevent recurrence is what separates a resilient AI product from a fragile demo.

---

## How it works

An incident controller monitors multi-window SLO burn rates and trips a circuit breaker to a fallback path when consecutive unhealthy windows occur:

```mermaid
flowchart LR
    OBS["Live Telemetry (5m & 1h Error Rate)"] --> BR{"Burn Rate >= 14.4x (SEV-1) or >= 6x (SEV-2)?"}
    BR -->|"No"| OK["Normal Routing (Primary Model)"]
    BR -->|"Yes"| TRI["Triage: Recent Release?"]
    TRI -->|"Yes"| RB["Step 1: Instant Config Rollback"]
    TRI -->|"No (Provider / Traffic Spike)"| CB["Step 2: Open Circuit Breaker -> Fallback Model / Degraded Mode"]
    RB --> COM["Step 3: Status Update + Incident Channel"]
    CB --> COM
    COM --> PM["Postmortem -> New Eval Case + Guardrail"]
```

### Circuit Breaker Recovery State Machine

A production circuit breaker should not snap straight from `OPEN` to `CLOSED` on a single successful request. Using a `HALF_OPEN` probe state ensures the upstream provider has truly stabilized before shifting 100% of traffic back:

```mermaid
stateDiagram-v2
    [*] --> CLOSED
    CLOSED --> OPEN: "failures >= fail_threshold (e.g. 3)"
    OPEN --> HALF_OPEN: "cooldown elapsed + probe succeeds"
    HALF_OPEN --> CLOSED: "successes >= recovery_successes (e.g. 2)"
    HALF_OPEN --> OPEN: "probe fails -> reset cooldown"
```

### Concrete numerical example: SLO error-budget burn rate

Suppose your monthly availability SLO is `99.5%` (error budget = `0.5% = 0.005` over `30` days = `720` hours):
- At `1x` burn rate (`0.5%` error rate), the monthly budget lasts the full `720` hours.
- If an upstream `429` storm pushes error rate to `7.5%` (`0.075`), the burn rate is:
  $$\text{burn\_rate} = \frac{0.075}{0.005} = 15.0\times$$
- At `15.0x` burn rate, you burn `15 / 720 = 2.08%` of your entire monthly error budget **every hour** (and exhaust the whole month's budget in `48` hours). That crosses the standard `14.4x` 1-hour SEV-1 paging threshold, triggering an immediate page and circuit-breaker trip after `3` consecutive unhealthy windows.

Using **multi-window** checks (`1h >= 14.4x` AND `5m >= 14.4x`) ensures you page immediately on a real outage while avoiding pages for a brief 1-minute blip that has already self-healed.

### First 10 minutes checklist (Mitigate -> Communicate -> Diagnose)

1. **Check recent changes:** Did a prompt, model, or index manifest deploy in the last 60 minutes? If yes, **roll back immediately** via config flag.
2. **Isolate upstream vs. internal:** Check provider status and `429`/`5xx` codes. If upstream is degraded, **open circuit breaker** to secondary provider/model or static fallback.
3. **Stop amplification:** Disable automatic retries on `429`s or cap retry budget (`<= 10%` of traffic) and pause non-essential background batch jobs.
4. **Communicate:** Open an incident channel, assign Incident Commander (IC), and post a factual update to stakeholders every `15–30` minutes.

---

## Structured Comparison Matrix: LLM Incident Modes & Mitigations

| Incident Mode | Primary Symptom | Immediate Mitigation (First 5 Min) | Do NOT Do | Postmortem Guardrail |
|---|---|---|---|---|
| **Upstream `429` / `5xx` Storm** | Sudden spike in `429`s, `p95 > 10s`, burn rate `>= 14.4x` | Open circuit breaker to secondary provider/model; pause batch jobs | Do not retry `429`s immediately without jitter | Exponential backoff + full jitter + `10%` retry budget |
| **Bad Prompt / Schema Release** | `SchemaErr% > 2%` or slice `NegFB% > 10%` after deploy | Flip canary/feature flag to `0%` (previous manifest) | Do not hot-edit prompts in prod | Add failing trace to Tier 1/2 CI gate |
| **Runaway Agent / Tool Loop** | Token spend spikes `5x–10x`, sessions hitting timeout | Kill queued jobs; enforce `max_steps` & per-session `$` cap | Do not raise timeout limits | Hard `max_steps` + loop-detection breaker in harness |
| **Prompt Injection / Data Exfil** | Unexpected tool calls, PII/secret pattern in outputs | Disable affected tool or tighten input/output guardrail | Do not rely solely on "ignore previous instructions" | Deterministic tool allowlist + output DLP scanner |
| **Vector Index / RAG Corruption** | Groundedness drops, citations point to wrong docs | Swap vector alias back to `N-1` immutable snapshot | Do not re-index live in place | Blue/green index snapshots + post-build smoke eval |

---

## Constructed Engineering Scenario (Hypothetical Failure)

> [!NOTE]
> **Hypothetical Incident: Retry Storm Amplifies a 2-Minute Provider Throttling Event**
>
> **Context:** A document-summarization API serves `300` req/min (`5` req/s) with a `99.5%` monthly availability SLO (`0.5%` error budget = `216` minutes of downtime equivalent per month). Clients are configured with `max_retries = 4` and a fixed `1.0s` delay (no jitter).
>
> **What went wrong:** At 14:00 UTC, the upstream model provider experiences a `2`-minute capacity dip and returns `429` on `30%` of requests. Every failed request triggers `4` synchronized retries at `+1s, +2s, +3s, +4s`, multiplying incoming request rate from `5` req/s to `18` req/s (`3.6x` load). That pushes the provider's per-org RPM limiter into `85%` `429` rejections, turning a `2`-minute blip into a `25`-minute `SEV-1` outage.
>
> **Impact Math:** During `25` minutes at `8.5%` net user-facing error rate (`17.0x` burn rate), the service consumes `25 / 60 * 17.0 / 720 = 0.98%` of the entire month's error budget (`~1%` in 25 minutes) and fails `637` user requests.
>
> **Remediation:**
> 1. Replace fixed-delay retries with `backoff_with_full_jitter` (`random.uniform(0, min(cap, base * 2**attempt))`) and a `10%` global retry budget.
> 2. Trip the `CircuitBreaker` after `3` consecutive unhealthy windows (`err > 5%`), routing traffic to a secondary provider/smaller fallback model until `HALF_OPEN` probes succeed.
> 3. Never retry deterministic `400` context-length or schema errors.

---

## Build it step by step

This pure-Python standard-library incident controller implements:
- `burn_rate` and multi-window `classify_severity` (`SEV-1` when both `1h` and `5m` burn rates `>= 14.4x`).
- `backoff_with_full_jitter` to desynchronize client retries during `429` storms.
- `CircuitBreaker` with full `CLOSED -> OPEN -> HALF_OPEN -> CLOSED` state machine and probe-failure re-opening.
- Unit tests verifying burn-rate math, multi-window filtering, jitter bounds, and circuit-breaker transitions.

```python
import random
from dataclasses import dataclass


def burn_rate(error_rate: float, slo_target: float = 0.995) -> float:
    error_budget = 1.0 - slo_target
    return error_rate / error_budget


def classify_severity(br_1h: float, br_5m: float) -> str:
    # Multi-window burn-rate check prevents paging on a 1-minute spike alone
    if br_1h >= 14.4 and br_5m >= 14.4:
        return "SEV-1"
    if br_1h >= 6.0 and br_5m >= 6.0:
        return "SEV-2"
    return "OK"


def backoff_with_full_jitter(attempt: int, base_s: float = 0.5, cap_s: float = 8.0, rng: random.Random | None = None) -> float:
    r = rng or random.Random(0)
    ceiling = min(cap_s, base_s * (2 ** attempt))
    return r.uniform(0.0, ceiling)


@dataclass
class CircuitBreaker:
    fail_threshold: int = 3
    recovery_successes: int = 2
    failures: int = 0
    successes: int = 0
    state: str = "CLOSED"  # CLOSED -> OPEN -> HALF_OPEN -> CLOSED

    def record(self, ok: bool) -> str:
        if self.state == "CLOSED":
            if ok:
                self.failures = 0
            else:
                self.failures += 1
                if self.failures >= self.fail_threshold:
                    self.state = "OPEN"
                    self.successes = 0
        elif self.state == "OPEN":
            if ok:
                self.state = "HALF_OPEN"
                self.successes = 1
        elif self.state == "HALF_OPEN":
            if ok:
                self.successes += 1
                if self.successes >= self.recovery_successes:
                    self.state = "CLOSED"
                    self.failures = 0
            else:
                self.state = "OPEN"
                self.successes = 0
        return self.state


def run_tests() -> None:
    # 1. Burn rate math
    assert abs(burn_rate(0.075, 0.995) - 15.0) < 1e-9
    assert classify_severity(15.0, 15.0) == "SEV-1"
    assert classify_severity(2.0, 20.0) == "OK"  # 5m spike without 1h confirmation

    # 2. Backoff with full jitter stays within [0, cap_s]
    rng = random.Random(99)
    delays = [backoff_with_full_jitter(a, base_s=0.5, cap_s=8.0, rng=rng) for a in range(6)]
    assert all(0.0 <= d <= 8.0 for d in delays)

    # 3. Circuit breaker state transitions: CLOSED -> OPEN -> HALF_OPEN -> CLOSED
    cb = CircuitBreaker(fail_threshold=3, recovery_successes=2)
    assert cb.record(False) == "CLOSED"
    assert cb.record(False) == "CLOSED"
    assert cb.record(False) == "OPEN"
    assert cb.record(True) == "HALF_OPEN"
    assert cb.record(True) == "CLOSED"

    # Re-open if HALF_OPEN probe fails
    cb2 = CircuitBreaker(fail_threshold=2, recovery_successes=2)
    cb2.record(False)
    assert cb2.record(False) == "OPEN"
    assert cb2.record(True) == "HALF_OPEN"
    assert cb2.record(False) == "OPEN"

    events = [
        ("00:01", 0.004, 0.004, True, "steady state"),
        ("00:05", 0.075, 0.075, False, "upstream 429 burst"),
        ("00:06", 0.080, 0.080, False, "retry storm amplifies 429s"),
        ("00:07", 0.085, 0.085, False, "3rd unhealthy window -> route to fallback"),
        ("00:09", 0.015, 0.012, True, "probe succeeds -> HALF_OPEN"),
        ("00:11", 0.005, 0.005, True, "2nd probe succeeds -> CLOSED"),
    ]
    cb_sim = CircuitBreaker(fail_threshold=3, recovery_successes=2)
    print("Incident timeline (SLO=99.5%, error budget=0.5%):")
    for ts, e1h, e5m, ok, note in events:
        br_1h = burn_rate(e1h)
        br_5m = burn_rate(e5m)
        sev = classify_severity(br_1h, br_5m)
        state = cb_sim.record(ok)
        print(f"  [{ts}] err={e1h:.1%} burn={br_1h:5.1f}x sev={sev:<5} breaker={state:<9} | {note}")
    print("All assertions passed!")


if __name__ == "__main__":
    run_tests()
```

**Observed output:**

```text
Incident timeline (SLO=99.5%, error budget=0.5%):
  [00:01] err=0.4% burn=  0.8x sev=OK    breaker=CLOSED    | steady state
  [00:05] err=7.5% burn= 15.0x sev=SEV-1 breaker=CLOSED    | upstream 429 burst
  [00:06] err=8.0% burn= 16.0x sev=SEV-1 breaker=CLOSED    | retry storm amplifies 429s
  [00:07] err=8.5% burn= 17.0x sev=SEV-1 breaker=OPEN      | 3rd unhealthy window -> route to fallback
  [00:09] err=1.5% burn=  3.0x sev=OK    breaker=HALF_OPEN | probe succeeds -> HALF_OPEN
  [00:11] err=0.5% burn=  1.0x sev=OK    breaker=CLOSED    | 2nd probe succeeds -> CLOSED
All assertions passed!
```

Notice how requiring `3` consecutive unhealthy windows before opening the circuit breaker avoids flapping on a single-minute blip, and requiring `2` successful probes in `HALF_OPEN` ensures the primary provider has actually recovered before restoring full traffic.

### Walkthrough of the Burn-Rate & Circuit-Breaker Controller

The implementation combines three standard SRE primitives adapted for LLM gateways:
- **Multi-window `classify_severity`**: Requires *both* `1h >= 14.4x` and `5m >= 14.4x` to declare `SEV-1` (and `>= 6.0x` on both for `SEV-2`). A transient 1-minute spike (`br_5m=20.0, br_1h=2.0`) returns `OK` instead of waking an engineer at 3:00 AM.
- **Full-jitter exponential backoff (`backoff_with_full_jitter`)**: Samples uniformly from `[0, min(cap_s, base_s * 2**attempt)]`, spreading retry attempts evenly across time so recovering providers are not hit by synchronized waves.
- **3-state `CircuitBreaker`**: Transitions `CLOSED -> OPEN` after `3` consecutive failures, enters `HALF_OPEN` on the first successful probe, requires `2` consecutive successes to return to `CLOSED`, and immediately snaps back to `OPEN` if a `HALF_OPEN` probe fails.
- **Unit-test coverage**: Assertions verify exact `15.0x` burn-rate math, multi-window spike filtering, jitter bounds `[0, 8.0]`, normal recovery (`CLOSED -> OPEN -> HALF_OPEN -> CLOSED`), and failed-probe re-opening (`HALF_OPEN -> OPEN`).

### Communication Cadence and Role Separation During SEV-1

When an LLM outage hits, having one engineer simultaneously debug prompts, answer executive Slack messages, and check provider status pages slows mitigation. Separate three roles from minute one:
- **Incident Commander (IC):** Owns severity classification, coordinates mitigation decisions (rollback vs. circuit breaker), and enforces the `15–30` minute update cadence. Does not touch code or dashboards directly.
- **Operations / Mitigation Lead:** Executes the config-flag rollback, pauses background batch jobs, verifies error-budget burn rate drops below `2x`, and monitors fallback model health.
- **Communications Lead (for customer-facing SEV-1):** Posts factual status-page updates (*"We are seeing elevated errors on AI-assisted exports and have routed traffic to a backup model; core app functionality is unaffected"*), avoiding speculation about root cause until verified.

### Blameless Postmortem Template for LLM Incidents

Run every postmortem within 48 hours of mitigation and capture these six sections:
1. **Impact & Error-Budget Math:** Exact duration, affected slices/tenants, total failed requests, and `%` of monthly error budget consumed.
2. **Manifest & Trace Evidence:** Exact `release_fingerprint`, `model_id`, `index_snapshot_id`, and `3–5` representative `trace_id`s.
3. **Timeline:** Minute-by-minute timestamps from first anomaly -> alert fired -> mitigation applied -> burn rate `< 2x`.
4. **Root Cause & Contributing Factors:** Distinguish the immediate trigger (e.g., upstream `429` burst) from the amplifier (e.g., fixed-delay retries without jitter).
5. **What Worked vs. What Hurt:** Note whether config rollback or circuit breakers worked as designed, and where runbooks or dashboards lagged.
6. **Dated Action Items:** Concrete engineering fixes (new CI regression case, retry budget cap, fallback probe) with an owner and due date.

---

## Common mistakes and debugging

- **Retrying `429 Rate Limit` or `400 Context Length Exceeded` without jitter or caps:** Retrying `400`s always fails, and retrying `429`s immediately creates a thundering herd that doubles your rate-limit pain. Respect `Retry-After`, add full jitter, and never retry non-idempotent tool calls blindly.
- **Debugging the prompt live while users see errors:** Roll back to the last known-good manifest first; debug in staging with the captured trace afterward.
- **No degraded-mode fallback:** If your primary model provider goes down, returning a smaller backup model or a helpful deterministic fallback ("Search is temporarily unavailable; here are top matching docs") is far better than a raw `500`.
- **Blaming individuals in postmortems:** Writing "engineer forgot to test edge case" fixes nothing. Writing "CI gate lacked a slice check for empty tool outputs; added test + gate" permanently hardens the system.
- **Snapping directly from `OPEN` to `CLOSED` without `HALF_OPEN`:** Sending 100% of queued traffic back to a barely-recovering provider immediately re-triggers the outage. Always ramp back through `HALF_OPEN` probes.

---

## Interview practice

1. **At 2:00 AM, your LLM gateway's `429` rate spikes to 12% and p95 latency jumps to 15 seconds. What are your first three actions?**
   <details>
   <summary>Model Answer</summary>

   First, check if a recent release or batch job caused the traffic spike and pause any non-critical batch/eval jobs. Second, trip the circuit breaker / route traffic to a secondary provider or smaller fallback model while capping client retries so you don't amplify the `429` storm. Third, open the incident channel, declare severity based on error-budget burn rate, and post a status update.
   </details>

2. **What makes an effective blameless postmortem for an LLM hallucination or safety incident?**
   <details>
   <summary>Model Answer</summary>

   It reconstructs the timeline with exact `trace_id`s and `release_fingerprint`s, quantifies user impact and error budget consumed, identifies the systemic gap (missing eval slice, unguarded tool output, or missing canary threshold), and assigns concrete, dated action items—including adding the sanitized failing case to the CI regression suite.
   </details>

3. **Why is multi-window burn-rate alerting (`1h` AND `5m`) superior to a single `5m` error-rate threshold?**
   <details>
   <summary>Model Answer</summary>

   A single `5m` threshold either pages too noisily on brief transient blips or has to be set so high that it misses slow-burn outages. Pairing a long window (`1h`) with a short confirmation window (`5m`) ensures you only page when an outage is both severe enough to threaten the monthly SLO and actively ongoing right now.
   </details>

4. **How do you safely fail over from OpenAI to Anthropic (or a self-hosted model) during an outage?**
   <details>
   <summary>Model Answer</summary>

   Keep a provider-agnostic gateway interface with pre-tested fallback manifests (Lesson 00) that have already passed Tier 1/2 offline gates on the fallback model. Never discover during a SEV-1 that your prompt's JSON mode or tool-calling schema behaves differently on the backup provider.
   </details>

5. **What is a "retry budget" and why is it better than a fixed `max_retries = 3` per request?**
   <details>
   <summary>Model Answer</summary>

   With `max_retries = 3`, if 100% of requests fail, total traffic quadruples (`4x`), crushing a struggling upstream. A retry budget caps total retries across the fleet to a fixed percentage (e.g., `<= 10%` of requests), shedding excess retries during systemic outages while still smoothing over isolated single-request blips.
   </details>

6. **How do you handle an active prompt-injection or data-exfiltration incident in an agentic system?**
   <details>
   <summary>Model Answer</summary>

   Immediately revoke or disable the high-risk tool/integration via feature flag, rotate any potentially exposed credentials, inspect OTel traces for affected `trace_id`s/tenants, and patch the harness (deterministic tool-argument validation, strict domain allowlists, and output DLP) rather than relying on system-prompt wording alone.
   </details>

7. **Why should your fallback model during a SEV-1 outage often be a smaller, faster model rather than another frontier model?**
   <details>
   <summary>Model Answer</summary>

   During a major provider outage, competitor frontier endpoints also experience spillover traffic spikes and `429` throttling. A smaller model (or a self-hosted open-weights model) has higher rate limits, lower latency, and lower cost—preserving core availability in degraded mode until primary capacity recovers.
   </details>

---

> [!cheatsheet] Incident Response for LLM Applications — Cheat Sheet
> - **Burn Rate:** $\text{error\_rate} / (1 - \text{SLO})$; `>= 14.4x` (1h & 5m) = SEV-1 page; `>= 6.0x` (6h & 30m) = SEV-2
> - **First 10 Min:** Roll back recent release -> Open circuit breaker / fallback model -> Pause batch jobs & cap retries -> Post status update
> - **Retry Rule:** Exponential backoff + full jitter + `10%` retry budget; never retry `400`s
> - **Postmortem Output:** Sanitized regression test + new alert/gate + owner + due date (no blame)

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Incident Response for LLM Applications Quiz](/practice/quiz/genai-26-05-incident-response-for-llm-applications/).

<details>
<summary><strong>1. With a 99.5% availability SLO (0.5% error budget), what is the burn rate if errors spike to 7.5%?</strong></summary>

`0.075 / 0.005 = 15.0x` — meaning the monthly error budget is being consumed 15 times faster than sustainable.
</details>

<details>
<summary><strong>2. Why should you roll back or switch to a fallback model before debugging a prompt during an outage?</strong></summary>

Mitigating user impact immediately stops error-budget burn; root-cause analysis can then happen safely offline using logged traces.
</details>

<details>
<summary><strong>3. Why are immediate retries on <code>429 Rate Limit</code> responses dangerous during a provider slowdown?</strong></summary>

They multiply request volume against an already overloaded endpoint, creating a retry storm that prolongs recovery.
</details>

<details>
<summary><strong>4. What is the purpose of requiring 3 consecutive unhealthy windows before opening a circuit breaker?</strong></summary>

It filters out brief single-minute transient blips and prevents rapid flapping between primary and fallback models.
</details>

<details>
<summary><strong>5. Which HTTP status class should an LLM client generally NOT retry?</strong></summary>

Deterministic `4xx` client errors (such as `400` invalid schema or context-length exceeded), except rate-limit `429` with backoff/jitter.
</details>

<details>
<summary><strong>6. What is the single most important concrete artifact a postmortem should add to prevent a repeat LLM quality incident?</strong></summary>

A sanitized regression test case (and/or automated gate/alert) added to the CI suite so that failure mode is caught before future deploys.
</details>

---

## References

- [Google SRE Workbook: Alerting on SLOs](https://sre.google/workbook/alerting-on-slos/) — multi-window, multi-burn-rate alerting math (`14.4x` and `6x` thresholds).
- [Google SRE Book: Postmortem Culture](https://sre.google/sre-book/postmortem-culture/) — blameless postmortems and actionable follow-ups.
- [AWS Builders' Library: Timeouts, Retries, and Backoff with Jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/) — preventing retry storms during upstream degradation.

---

## Summary

You now know how to recognize LLM-specific incident modes, quantify urgency with SLO burn rates, stabilize production using rollbacks and circuit breakers, and run blameless postmortems that harden your gates.

---

Previous: [Monitoring Quality and Feedback Loops](../04-monitoring-quality-and-feedback-loops/README.md) · Next: [Capstone: An LLMOps Runbook](../06-capstone-an-llmops-runbook/README.md) · Track overview: [Track: LLMOps in Production](../README.md)
