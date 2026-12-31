# Testing Context Changes

**Track 24: Context Engineering · Lesson 7 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **Never ship a context change on vibes.** Changing chunk size, compaction thresholds, or block ordering can silently drop a critical constraint on 15% of queries while looking fine on one manual test.
> 2. **Build a golden evaluation set.** Each test case pairs a scenario with `required_facts` (must survive into the assembled context) and a `max_tokens` budget.
> 3. **Measure quality, cost, and cache efficiency together.** Track `pass_rate`, `avg_tokens`, and `cache_hit_rate` side by side so you see both accuracy gains and cost regressions.
> 4. **Enforce CI regression gates.** A candidate context builder should only ship if `pass_rate >= baseline` and `avg_tokens` / latency stay within budget.

> [!key]
> **Treat context assembly as testable software: run a deterministic eval set checking fact retention, token budget compliance, and cache hit rate before shipping any change.**

<!-- play: genai-agent-memory -->

## Why this matters

Every context optimization introduces a trade-off:
- Raising `min_score` in retrieval cuts tokens, but might drop a subtle cross-reference needed for edge cases.
- Tightening `keep_recent` in compaction saves money, but might lose a parameter from 3 turns ago.
- Reordering blocks might fix recency attention, but accidentally break the KV-cache prefix.

Without an automated evaluation harness, teams discover these regressions in production from user complaints or surprise invoices.

This lesson covers:
- **An evaluation set for context changes**: defining deterministic `EvalCase` assertions (`required_facts` + `max_tokens`).
- **Measuring quality against cost**: computing `pass_rate`, `avg_tokens`, and `cache_hit_rate` in one pass.
- **Catching regressions**: gating deployments on explicit quality-and-cost assertions.

## How it works

### Context evaluation and regression gate

```mermaid
flowchart LR
    Set["Golden Eval Set\n(cases with required_facts & max_tokens)"] --> Run["Run Baseline & Candidate\nContext Builders"]
    Run --> Metrics["Compute Metrics:\npass_rate, avg_tokens, cache_hit_rate"]
    Metrics --> Gate{"pass_rate >= baseline\nAND avg_tokens <= target?"}
    Gate -- "Yes" --> Ship["Approve context change"]
    Gate -- "No" --> Block["Block & inspect failing case_ids"]
```

### Concrete worked example: gating a context redesign

Suppose we have 4 golden cases (`c1`–`c4`), each with two `required_facts` and a `max_tokens = 2,500` ceiling:
- **Baseline builder** (raw logs inline, dynamic query first, no pinned facts):
  - `c1` (`3,400` tok), `c2` (`3,600` tok), `c4` (`3,200` tok): all exceed `max_tokens = 2,500`!
  - `c3` (`3,900` tok): exceeds budget *and* drops `limit_512mb` due to truncation.
  - Result: `pass_rate = 0%`, `avg_tokens = 3,525`, `cache_hit_rate = 0.0%`.
- **Candidate builder** (static prefix cached at `1,000` tok, offloaded logs, pinned facts):
  - All 4 cases retain both `required_facts` and stay under `1,480` tokens (`<= 2,500`).
  - Result: `pass_rate = 100%`, `avg_tokens = 1,435`, `cache_hit_rate = 69.7%`.
  - Gate check (`pass_rate >= baseline and avg_tokens < baseline`): **`True`**.

## Build it step by step

Run this pure-Python 3 script to execute `run_eval` against `baseline_builder` and `candidate_builder`, inspect per-case failures, and evaluate the release gate.

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class EvalCase:
    case_id: str
    required_facts: tuple[str, ...]
    max_tokens: int


def run_eval(cases: list[EvalCase], builder_fn) -> dict:
    passed = 0
    total_tokens = 0
    total_cache_hits = 0
    failures = []

    for c in cases:
        context_text, tokens, cache_hit_tokens = builder_fn(c.case_id)
        has_all_facts = all(f in context_text for f in c.required_facts)
        within_budget = tokens <= c.max_tokens
        if has_all_facts and within_budget:
            passed += 1
        else:
            failures.append((c.case_id, has_all_facts, within_budget, tokens))
        total_tokens += tokens
        total_cache_hits += cache_hit_tokens

    n = len(cases)
    return {
        "pass_rate": passed / n,
        "avg_tokens": total_tokens / n,
        "cache_hit_rate": total_cache_hits / max(1, total_tokens),
        "failures": failures,
    }


def baseline_builder(case_id: str) -> tuple[str, int, int]:
    # Bloated: keeps full raw logs, puts dynamic query first (0 cache hit), drops late fact in c3
    data = {
        "c1": ("query=502; raw_log=2000_lines; fact:cert_expired; fact:auth-svc", 3400, 0),
        "c2": ("query=lag; raw_log=2000_lines; fact:slot_active; fact:pg16", 3600, 0),
        "c3": ("query=oom; raw_log=2000_lines; fact:pod_killed", 3900, 0),  # missing limit_512mb
        "c4": ("query=dns; raw_log=2000_lines; fact:ttl_300; fact:old_ip", 3200, 0),
    }
    return data[case_id]


def candidate_builder(case_id: str) -> tuple[str, int, int]:
    # Redesigned: static prefix cached (1000 tokens), offloaded logs, pinned facts
    data = {
        "c1": ("sys+tools; pinned:cert_expired,auth-svc; ptr://log1", 1450, 1000),
        "c2": ("sys+tools; pinned:slot_active,pg16; ptr://log2", 1480, 1000),
        "c3": ("sys+tools; pinned:pod_killed,limit_512mb; ptr://log3", 1420, 1000),
        "c4": ("sys+tools; pinned:ttl_300,old_ip; ptr://log4", 1390, 1000),
    }
    return data[case_id]


eval_set = [
    EvalCase("c1", ("cert_expired", "auth-svc"), 2500),
    EvalCase("c2", ("slot_active", "pg16"), 2500),
    EvalCase("c3", ("pod_killed", "limit_512mb"), 2500),
    EvalCase("c4", ("ttl_300", "old_ip"), 2500),
]

base = run_eval(eval_set, baseline_builder)
cand = run_eval(eval_set, candidate_builder)

print(f"Baseline:  pass={base['pass_rate']:.0%}, avg_tokens={base['avg_tokens']:.0f}, cache_hit={base['cache_hit_rate']:.1%}, failures={base['failures']}")
print(f"Candidate: pass={cand['pass_rate']:.0%}, avg_tokens={cand['avg_tokens']:.0f}, cache_hit={cand['cache_hit_rate']:.1%}, failures={cand['failures']}")
print(f"Gate check (pass_rate >= baseline and avg_tokens < baseline): {cand['pass_rate'] >= base['pass_rate'] and cand['avg_tokens'] < base['avg_tokens']}")
```

**Observed output:**

```text
Baseline:  pass=0%, avg_tokens=3525, cache_hit=0.0%, failures=[('c1', True, False, 3400), ('c2', True, False, 3600), ('c3', False, False, 3900), ('c4', True, False, 3200)]
Candidate: pass=100%, avg_tokens=1435, cache_hit=69.7%, failures=[]
Gate check (pass_rate >= baseline and avg_tokens < baseline): True
```

## Common mistakes and debugging

- **Evaluating only on "happy path" short prompts**: Short prompts never trigger eviction, compaction, or tool-output offloading. Your eval set must include long-horizon, high-token stress cases.
- **Checking `pass_rate` without checking `avg_tokens` or `cache_hit_rate`**: A change that boosts accuracy by `1%` while tripling token cost or breaking prefix caching can blow up production latency and spend.
- **Testing context builders without inspecting the exact assembled string**: Always log `failures` with `(case_id, has_all_facts, within_budget, tokens)` so you know *why* a case failed (missing fact vs. budget overflow).

## Interview practice

1. **How can you unit-test a context-engineering change quickly and deterministically without paying for live LLM calls on every commit?**
   <details>
   <summary>Model Answer</summary>

   Separate context-assembly tests from end-to-end LLM evals. In fast CI unit tests, assert that the assembled context for golden cases contains all `required_facts`, stays under `max_tokens`, and preserves the expected static prefix (`cache_hit_rate`). Reserve live LLM-as-judge or end-to-end task evals for nightly or pre-release runs.
   </details>

2. **What three metrics should every context-change report include?**
   <details>
   <summary>Model Answer</summary>

   Quality/task pass rate (e.g., fact retention or answer accuracy), token cost (`avg_tokens` / `peak_tokens`), and `cache_hit_rate` (to verify prefix stability wasn't accidentally broken).
   </details>

> [!cheatsheet] Testing Context Changes — Quick Reference
> - **Two-layer testing:** Fast deterministic assembly tests (`required_facts`, `max_tokens`, prefix hash) in CI + end-to-end task evals before release.
> - **Stress cases:** Include multi-turn compaction, noisy retrieval, and `>3,000`-token tool outputs in your golden set.
> - **Release gate:** Block if `pass_rate` drops OR `avg_tokens` / uncached tokens spike unexpectedly.

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Testing Context Changes Quiz](/practice/quiz/genai-24-06-testing-context-changes/).

<details>
<summary><strong>1. What two conditions must an `EvalCase` satisfy to pass in `run_eval`?</strong></summary>

All `required_facts` must be present in the assembled context (`has_all_facts`), and total tokens must be `<= max_tokens` (`within_budget`).
</details>

<details>
<summary><strong>2. Why did `c3` fail on both checks in `baseline_builder`?</strong></summary>

Its token count (`3,900`) exceeded `max_tokens` (`2,500`), and it was missing the required fact `limit_512mb`.
</details>

<details>
<summary><strong>3. Why is `cache_hit_rate` tracked alongside `pass_rate` and `avg_tokens`?</strong></summary>

To catch regressions where a context change accidentally inserts volatile data early in the prompt and destroys KV-cache prefix reuse.
</details>

<details>
<summary><strong>4. Why should golden eval sets include long-context stress cases?</strong></summary>

Because short prompts never exercise eviction, compaction, or tool-output offloading—the exact code paths where production bugs hide.
</details>

<details>
<summary><strong>5. True or False: You must call a live LLM API to verify whether a compaction rule preserved `required_facts` or stayed under `max_tokens`.</strong></summary>

False. Fact presence, token counts, and prefix cache hits can all be verified deterministically in pure Python before any LLM call.
</details>

<details>
<summary><strong>6. What is a regression gate?</strong></summary>

An automated pass/fail check that blocks a change if quality drops below baseline or cost/tokens exceed allowed thresholds.
</details>

## References

- [Anthropic Docs: Evaluate prompts and systems](https://docs.anthropic.com/en/docs/test-and-evaluate/develop-tests)
- [OpenAI Docs: Evaluation best practices](https://platform.openai.com/docs/guides/evals)

## Summary

Context engineering requires the same test discipline as any backend subsystem. By maintaining a golden eval set that asserts fact retention, token budgets, and prefix-cache stability, you catch regressions early and ship optimizations with confidence.

---

Previous: [Tool Results and Long Outputs](../05-tool-results-and-long-outputs/README.md) · Next: [Capstone: Redesign the Context of an Agent](../07-capstone-redesign-the-context-of-an-agent/README.md) · Track overview: [Track: Context Engineering](../README.md)
