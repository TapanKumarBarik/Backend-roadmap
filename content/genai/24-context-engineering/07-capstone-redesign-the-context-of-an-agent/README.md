# Capstone: Redesign the Context of an Agent

**Track 24: Context Engineering · Lesson 8 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **Measure the baseline first.** Before changing anything, record total input tokens, peak prompt size, KV-cache hits, and retained facts across the full agent trajectory.
> 2. **Apply changes incrementally and measure each one.** Layering (1) prefix-cache ordering, (2) tool-output pointer offloading, and (3) rolling structured compaction isolates how much each change contributes.
> 3. **Tool offloading cuts the biggest chunk of tokens; compaction caps the tail.** In our 5-step debugging trajectory, offloading alone drops cumulative input tokens from `34,106` to `9,075` and restores `5/5` retained facts; compaction trims peak prompt further to `1,770`.
> 4. **Report quality and cost together.** A redesign succeeds only when both fact retention (`5/5`) and token/cache efficiency improve simultaneously.

> [!key]
> **A disciplined context redesign measures a baseline, applies one architectural change at a time, and proves both higher fact retention and lower uncached token cost.**

<!-- play: genai-context-window -->

## Why this matters

Everything in Track 24 comes together when you inherit a real, struggling agent: it hits its `8,192`-token context limit by Step 3, forgets early diagnostic facts (`2/5` retained), gets `0` KV-cache hits, and burns `34,106` input tokens in just 5 steps. Rather than guessing which tweak to make, you run a structured engineering redesign.

This capstone covers:
- **Measure a baseline**: quantify total tokens, peak prompt size, cached tokens, and fact retention on a 5-step trajectory.
- **Apply three changes**: (1) prefix-cache ordering, (2) tool-output pointer offloading, and (3) rolling structured compaction.
- **Report quality and cost**: compare all four stages side by side in a clear engineering report.

## How it works

### Incremental three-stage redesign pipeline

```mermaid
flowchart LR
    B["0. Baseline\n34,106 tok | peak 8,192 | 2/5 facts"] --> C1["1. +Prefix Cache Ordering\n34,106 tok | cached 4,800 | 2/5 facts"]
    C1 --> C2["2. +Tool Pointer Offloading\n9,075 tok | peak 2,225 | 5/5 facts"]
    C2 --> C3["3. +Rolling Structured Compaction\n8,245 tok | peak 1,770 | 5/5 facts"]
```

### Concrete worked example: 5-step incident-response agent

Our agent runs a 5-step incident investigation (`static_prefix = 1,200` tokens, `context_limit = 8,192`):
- Step 1: `2,200` raw tool tokens (`gateway=502`)
- Step 2: `2,400` raw tool tokens (`auth_svc=503`)
- Step 3: `2,100` raw tool tokens (`cert_expired=true`)
- Step 4: `1,800` raw tool tokens (`cert_rotated=ok`)
- Step 5: `1,900` raw tool tokens (`gateway=200`)

Watch what each change accomplishes when measured independently:
1. **Change 1 — Prefix-cache ordering**: Moving `system + tools` (`1,200` tokens) to a stable prefix does not reduce total prompt tokens (`34,106`), nor does it fix overflow (`peak = 8,192`, `facts = 2/5`), *but* it unlocks `4,800` cached prefix tokens across Steps 2–5.
2. **Change 2 — Tool-output pointer offloading**: Replacing each `1,800–2,400`-token raw tool output with a `95`-token `artifact://` preview slashes cumulative tokens by `73.4%` (`34,106 -> 9,075`), drops peak prompt from `8,192` to `2,225`, and eliminates overflow truncation so all `5/5` facts survive!
3. **Change 3 — Rolling structured compaction**: Keeping `pinned_facts` (`40` tok each) plus a `2`-turn verbatim rolling window trims cumulative tokens further to `8,245` (`75.8%` total reduction vs. baseline) and caps peak prompt at `1,770` tokens—keeping the agent bounded even if the run continues to 20+ steps.

## Build it step by step

Run this pure-Python 3 script to simulate all four stages on the 5-step trajectory and print the quality-and-cost comparison table.

```python
from dataclasses import dataclass


@dataclass
class StepRecord:
    step: int
    raw_tool_tokens: int
    pinned_fact: str


def simulate_agent(
    steps: list[StepRecord],
    static_prefix_tokens: int,
    apply_prefix_cache: bool,
    apply_tool_offload: bool,
    apply_compaction: bool,
    context_limit: int = 8192,
) -> dict:
    total_input_tokens = 0
    cached_tokens = 0
    history_tokens = 0
    retained_facts = set()
    peak_prompt = 0
    window_history: list[int] = []

    for s in steps:
        tool_tok = 95 if apply_tool_offload else s.raw_tool_tokens
        step_tok = 110 + tool_tok  # thought/action + tool result

        if apply_compaction:
            window_history.append(step_tok)
            if len(window_history) > 2:
                window_history.pop(0)
            # Pinned facts (~40 tok each) + last 2 verbatim turns
            history_tokens = len(retained_facts) * 40 + sum(window_history)
        else:
            history_tokens += step_tok

        prompt_tok = static_prefix_tokens + history_tokens
        if prompt_tok <= context_limit:
            retained_facts.add(s.pinned_fact)
        else:
            # Overflow truncation drops oldest facts when uncompacted
            prompt_tok = context_limit

        peak_prompt = max(peak_prompt, prompt_tok)
        total_input_tokens += prompt_tok
        if apply_prefix_cache and s.step > 1:
            cached_tokens += static_prefix_tokens

    return {
        "total_tokens": total_input_tokens,
        "peak_prompt": peak_prompt,
        "cached_tokens": cached_tokens,
        "facts_kept": len(retained_facts),
        "facts_total": len(steps),
    }


trajectory = [
    StepRecord(1, 2200, "gateway=502"),
    StepRecord(2, 2400, "auth_svc=503"),
    StepRecord(3, 2100, "cert_expired=true"),
    StepRecord(4, 1800, "cert_rotated=ok"),
    StepRecord(5, 1900, "gateway=200"),
]

configs = [
    ("0. Baseline (raw, no cache, no compact)", False, False, False),
    ("1. +Prefix cache ordering", True, False, False),
    ("2. +Tool output pointer offloading", True, True, False),
    ("3. +Rolling structured compaction", True, True, True),
]

for label, c1, c2, c3 in configs:
    r = simulate_agent(trajectory, 1200, c1, c2, c3)
    print(f"{label:<40} | total={r['total_tokens']:>6,} | peak={r['peak_prompt']:>5,} | cached={r['cached_tokens']:>5,} | facts={r['facts_kept']}/{r['facts_total']}")
```

**Observed output:**

```text
0. Baseline (raw, no cache, no compact)  | total=34,106 | peak=8,192 | cached=    0 | facts=2/5
1. +Prefix cache ordering                | total=34,106 | peak=8,192 | cached=4,800 | facts=2/5
2. +Tool output pointer offloading       | total= 9,075 | peak=2,225 | cached=4,800 | facts=5/5
3. +Rolling structured compaction        | total= 8,245 | peak=1,770 | cached=4,800 | facts=5/5
```

## Common mistakes and debugging

- **Applying all three changes at once without ablating**: If something breaks or a metric doesn't move, you won't know which change helped or hurt. Always measure step by step.
- **Compacting before offloading tool outputs**: Trying to summarise `2,400`-token raw logs every turn is slow and expensive; offloading the raw payload to `artifact://` first eliminates `95%` of the bloat before compaction even runs.
- **Reporting only token savings without fact retention**: Cutting tokens by `80%` while dropping `facts_kept` from `5/5` to `2/5` is a regression, not an optimization.

## Interview practice

1. **You inherit an agent that hits context overflow at Step 4 and costs too much. In what order do you apply context-engineering fixes and why?**
   <details>
   <summary>Model Answer</summary>

   First, measure a baseline (`total_tokens`, `peak_prompt`, `cache_hit`, `facts_kept`). Second, stabilize the static prefix (`system + tools`) for immediate KV-cache savings. Third, offload large tool outputs to `artifact://` pointers, which removes the single largest source of quadratic token growth. Fourth, add rolling structured compaction so long-horizon conversations stay bounded.
   </details>

2. **Why did Change 1 (`+Prefix cache ordering`) leave `total_tokens` at `34,106` while still being a valuable improvement?**
   <details>
   <summary>Model Answer</summary>

   Prefix caching does not reduce the *logical* token count of the prompt, so `total_tokens` and `peak_prompt` stay the same—but `4,800` of those tokens are served from the KV cache instead of recomputing prefill, lowering latency and input-token billing.
   </details>

> [!cheatsheet] Capstone Agent Redesign — Quick Reference
> - **Measure first:** `total_tokens`, `peak_prompt`, `cached_tokens`, `facts_kept / facts_total`.
> - **Order of operations:** (1) Prefix-stable ordering → (2) Tool-output pointer offloading → (3) Rolling structured compaction.
> - **Success bar:** Higher or equal fact retention (`5/5`) AND lower uncached token cost.

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Capstone Agent Context Redesign Quiz](/practice/quiz/genai-24-07-capstone-redesign-the-context-of-an-agent/).

<details>
<summary><strong>1. In the capstone simulation, why did the baseline only retain `2/5` facts?</strong></summary>

Because uncompacted raw tool outputs pushed `prompt_tok` past `context_limit = 8,192` after Step 2, causing overflow truncation on Steps 3–5.
</details>

<details>
<summary><strong>2. Which single change produced the largest drop in `total_tokens`?</strong></summary>

Change 2 (`+Tool output pointer offloading`), which dropped `total_tokens` from `34,106` to `9,075` and restored `5/5` facts.
</details>

<details>
<summary><strong>3. What did Change 3 (`+Rolling structured compaction`) improve beyond Change 2?</strong></summary>

It reduced `total_tokens` further (`9,075 -> 8,245`) and lowered `peak_prompt` (`2,225 -> 1,770`), keeping the prompt bounded over longer runs.
</details>

<details>
<summary><strong>4. How many tokens were served from the prefix cache after Change 1?</strong></summary>

`4,800` tokens (`1,200` static prefix tokens reused on Steps 2, 3, 4, and 5).
</details>

<details>
<summary><strong>5. True or False: You should apply compaction *before* tool-output offloading to maximize efficiency.</strong></summary>

False. Offloading raw tool outputs to pointers first removes ~95% of the payload cheaply in host code so compaction doesn't waste compute summarising log noise.
</details>

<details>
<summary><strong>6. What must a capstone context-redesign report always pair with cost savings?</strong></summary>

Quality/fact-retention metrics (`facts_kept` or eval `pass_rate`) to prove cost was not cut at the expense of correctness.
</details>

## References

- [Anthropic Engineering: Effective context engineering for AI agents](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- [Anthropic Docs: Prompt caching](https://docs.anthropic.com/en/docs/build-with-claude/prompt-caching)
- [Liu et al. (2023): Lost in the Middle (arXiv:2307.03172)](https://arxiv.org/abs/2307.03172)

## Summary

Redesigning an agent's context is an empirical engineering loop: measure a baseline, apply prefix-stable ordering, offload bulky tool outputs to pointers, add rolling structured compaction, and verify that both fact retention (`5/5`) and token efficiency (`8,245` vs `34,106`) improve.

---

Previous: [Testing Context Changes](../06-testing-context-changes/README.md) · Track overview: [Track: Context Engineering](../README.md)
