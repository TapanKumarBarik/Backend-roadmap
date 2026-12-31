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

### Concrete numerical example: SLO error-budget burn rate

Suppose your monthly availability SLO is `99.5%` (error budget = `0.5% = 0.005` over `30` days = `720` hours):
- At `1x` burn rate (`0.5%` error rate), the monthly budget lasts the full `720` hours.
- If an upstream `429` storm pushes error rate to `7.5%` (`0.075`), the burn rate is:
  $$\text{burn\_rate} = \frac{0.075}{0.005} = 15.0\times$$
- At `15.0x` burn rate, you burn `15 / 720 = 2.08%` of your entire monthly error budget **every hour** (and exhaust the whole month's budget in `48` hours). That crosses the standard `14.4x` 1-hour SEV-1 paging threshold, triggering an immediate page and circuit-breaker trip after `3` consecutive unhealthy windows.

### First 10 minutes checklist (Mitigate -> Communicate -> Diagnose)

1. **Check recent changes:** Did a prompt, model, or index manifest deploy in the last 60 minutes? If yes, **roll back immediately** via config flag.
2. **Isolate upstream vs. internal:** Check provider status and `429`/`5xx` codes. If upstream is degraded, **open circuit breaker** to secondary provider/model or static fallback.
3. **Stop amplification:** Disable automatic retries on `429`s or cap retry budget (`<= 10%` of traffic) and disable non-essential background batch jobs.
4. **Communicate:** Open an incident channel, assign Incident Commander (IC), and post a factual update to stakeholders every `15–30` minutes.

---

## Build it step by step

This pure-Python standard-library script computes multi-window SLO burn rates against a `99.5%` SLO, assigns `SEV-1` / `SEV-2` / `OK` severity, and runs a 3-strike `CircuitBreaker` that opens during a `429` retry storm and closes once the fallback stabilizes.

```python
def burn_rate(error_rate: float, slo_target: float = 0.995) -> float:
    error_budget = 1.0 - slo_target
    return error_rate / error_budget


class CircuitBreaker:
    def __init__(self, fail_threshold: int = 3):
        self.fail_threshold = fail_threshold
        self.failures = 0
        self.state = "CLOSED"

    def record(self, ok: bool) -> str:
        if ok:
            self.failures = 0
            self.state = "CLOSED"
        else:
            self.failures += 1
            if self.failures >= self.fail_threshold:
                self.state = "OPEN"
        return self.state


cb = CircuitBreaker(fail_threshold=3)
events = [
    ("00:01", 0.004, True, "steady state"),
    ("00:05", 0.075, False, "upstream 429 burst"),
    ("00:06", 0.080, False, "retry storm amplifies 429s"),
    ("00:07", 0.085, False, "3rd consecutive unhealthy window"),
    ("00:08", 0.010, True, "fallback model active; primary recovering"),
]

print("Incident timeline (SLO=99.5%, error budget=0.5%):")
for ts, err, ok, note in events:
    br = burn_rate(err)
    state = cb.record(ok)
    sev = "SEV-1" if br >= 14.4 else ("SEV-2" if br >= 6.0 else "OK")
    print(f"  [{ts}] err={err:.1%} burn={br:5.1f}x sev={sev:<5} breaker={state:<6} | {note}")
```

**Observed output:**

```text
Incident timeline (SLO=99.5%, error budget=0.5%):
  [00:01] err=0.4% burn=  0.8x sev=OK    breaker=CLOSED | steady state
  [00:05] err=7.5% burn= 15.0x sev=SEV-1 breaker=CLOSED | upstream 429 burst
  [00:06] err=8.0% burn= 16.0x sev=SEV-1 breaker=CLOSED | retry storm amplifies 429s
  [00:07] err=8.5% burn= 17.0x sev=SEV-1 breaker=OPEN   | 3rd consecutive unhealthy window
  [00:08] err=1.0% burn=  2.0x sev=OK    breaker=CLOSED | fallback model active; primary recovering
```

Notice how requiring `3` consecutive unhealthy windows before opening the circuit breaker avoids flapping on a single-minute blip, while still tripping within 3 minutes of a sustained `15x+` burn-rate incident.

---

## Common mistakes and debugging

- **Retrying `429 Rate Limit` or `400 Context Length Exceeded` without jitter or caps:** Retrying `400`s always fails, and retrying `429`s immediately creates a thundering herd that doubles your rate-limit pain. Respect `Retry-After`, add full jitter, and never retry non-idempotent tool calls blindly.
- **Debugging the prompt live while users see errors:** Roll back to the last known-good manifest first; debug in staging with the captured trace afterward.
- **No degraded-mode fallback:** If your primary model provider goes down, returning a smaller backup model or a helpful deterministic fallback ("Search is temporarily unavailable; here are top matching docs") is far better than a raw `500`.
- **Blaming individuals in postmortems:** Writing "engineer forgot to test edge case" fixes nothing. Writing "CI gate lacked a slice check for empty tool outputs; added test + gate" permanently hardens the system.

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

---

> [!cheatsheet] Incident Response for LLM Applications — Cheat Sheet
> - **Burn Rate:** $\text{error\_rate} / (1 - \text{SLO})$; `>= 14.4x` (1h) = SEV-1 page; `>= 6.0x` (6h) = SEV-2
> - **First 10 Min:** Roll back recent release -> Open circuit breaker / fallback model -> Pause batch jobs & cap retries -> Post status update
> - **Retry Rule:** Exponential backoff + full jitter + max retry budget; never retry `400`s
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
