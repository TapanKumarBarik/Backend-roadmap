# What Goes into a Context, and Why Order Matters

**Track 24: Context Engineering · Lesson 1 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **A context window is a shared, ordered byte-like array of tokens.** System instructions, tool schemas, retrieved chunks, memory, conversation history, tool outputs, and the current user query all compete for the same fixed `N`-token budget.
> 2. **Order controls KV-cache hit rate.** Prefix caching reuses attention keys/values only from token `0` up to the first changed token; placing dynamic text (timestamps, retrieval, user queries) before static system/tool blocks invalidates the entire prefix cache on every turn.
> 3. **Order controls attention recall.** Transformer models exhibit a U-shaped ("lost in the middle") recall curve: tokens at the beginning (primacy) and end (recency) receive higher effective attention than tokens buried in the middle.
> 4. **Context engineering is systems engineering.** Rather than tweaking phrasing in a single prompt, you design a deterministic pipeline that budgets, ranks, compacts, offloads, and tests what enters every model call.

> [!key]
> **Place static blocks first for KV-cache prefix hits, dynamic current-turn state last for recency attention, and never bury critical constraints in the middle of a long context.**

<!-- play: genai-context-window -->

## Why this matters

When a prototype LLM call starts failing in production—ignoring a formatting rule, hallucinating over an old tool output, or costing 5x more per turn than expected—teams often blame the model weights or rewrite the system prompt adjectives. In practice, most production failures are **context assembly bugs**: the right information was missing, duplicated, stale, buried in the middle of 12,000 tokens, or placed in an order that defeated prompt caching.

This lesson establishes the foundation for Track 24. It covers:
- **The parts of a context**: the six distinct functional blocks that share a model's input window.
- **Position and attention effects**: why token order governs both **KV-cache economics** (prefix stability) and **model accuracy** (primacy, recency, and the U-shaped middle dip).
- **A map of the techniques that follow**: how budgeting, ranking, compaction, memory, tool-output offloading, and evaluation fit together into one pipeline.

## How it works

### The six parts of a context and their volatility

Every LLM API call serializes a structured list of messages and schemas into a single flat sequence of tokens. Grouping those tokens by **volatility** (how often they change from turn to turn) gives you the canonical ordering:

```mermaid
flowchart LR
    S["1. System Prompt\n(volatility: static)"] --> T["2. Tool Schemas\n(volatility: static)"]
    T --> M["3. Long-Term Memory\n(volatility: session-stable)"]
    M --> R["4. Retrieved Chunks\n(volatility: per-query)"]
    R --> H["5. Conversation & Tool History\n(volatility: append-only / rolling)"]
    H --> U["6. Current User Query\n(volatility: every turn)"]
```

Notice why this exact left-to-right order works:
1. **Prefix cache alignment**: Inference engines and API providers cache the Key-Value (KV) tensors of the **longest unchanged prefix** starting at token index `0`. Because `System Prompt` and `Tool Schemas` do not change between turns, keeping them at the front lets Turn 2, Turn 3, and Turn 20 reuse those cached KV states without recomputing prefill attention over them.
2. **Primacy and recency**: Empirical studies (such as *Lost in the Middle*, Liu et al., 2023) show that accuracy is highest when relevant information appears at the **very start** (primacy) or **very end** (recency) of the prompt, and degrades significantly when placed in the middle of long contexts. Putting core rules at the start (`System`) and the active task/latest observation at the end (`Current User Query`) aligns with how attention behaves.

### Concrete worked example: ordering a 2-turn SRE agent

Suppose an SRE agent has a `2,220`-token prompt on Turn 2:
- `sys_prompt`: `450` tokens (static)
- `tool_schemas`: `800` tokens (static)
- `user_profile` (memory): `150` tokens (session-stable)
- `rag_runbook` (retrieved): `520` tokens (changes per query)
- `turn1_history`: `210` tokens (appended after Turn 1)
- `user_query`: `90` tokens (changes every turn)

Compare two assembly orders on Turn 2:
- **Static-first (`sys_prompt -> tool_schemas -> user_profile -> rag_runbook -> turn1_history -> user_query`)**: The first `450 + 800 + 150 = 1,400` tokens are byte-for-byte identical to Turn 1. Prefix cache hit = `1,400 / 2,220` (`63.1%`).
- **Dynamic-first (`rag_runbook -> user_query -> sys_prompt -> ...`)**: Token `0` already differs from Turn 1 because `rag_runbook` changed. Prefix cache hit = `0 / 2,220` (`0.0%`). Even though the *exact same tokens* are sent, you pay full prefill compute and latency for all `2,220` tokens.

### A map of the techniques that follow

| Lesson | Technique | Primary failure mode it prevents |
| :--- | :--- | :--- |
| **01** | Context Budgets & Token Accounting | Silent truncation and output-token starvation |
| **02** | Selecting & Ranking | Filling the window with near-duplicate or low-signal chunks |
| **03** | Compaction & Summarisation | Unbounded history growth across multi-turn conversations |
| **04** | Memory Tiers | Mixing ephemeral scratchpads with durable user/system facts |
| **05** | Tool Results & Long Outputs | A single 3,000-token log dump blowing up every subsequent turn |
| **06** | Testing Context Changes | Shipping prompt/retrieval tweaks that regress accuracy or double cost |
| **07** | Capstone Redesign | Integrating all techniques into a measured agent loop |

## Build it step by step

Run this pure-Python 3 script to simulate a two-turn context assembly, measure the KV-cache prefix hit rate for static-first vs. dynamic-first ordering, and inspect the U-shaped position attention weights.

```python
from dataclasses import dataclass
import math


@dataclass(frozen=True)
class ContextBlock:
    name: str
    role: str  # "system", "tools", "memory", "retrieval", "history", "user"
    tokens: int
    volatility: int  # 0 = static, 1 = session-stable, 2 = turn-dynamic
    content: str


def cache_prefix_tokens(prev_blocks: list[ContextBlock], curr_blocks: list[ContextBlock]) -> int:
    """Count leading tokens identical across two consecutive turns (KV-cache prefix hit)."""
    hit = 0
    for a, b in zip(prev_blocks, curr_blocks):
        if a.name == b.name and a.content == b.content:
            hit += a.tokens
        else:
            break
    return hit


def u_shaped_attention_weight(pos_idx: int, total_blocks: int) -> float:
    """Model the U-shaped position effect: primacy (start) and recency (end) > middle."""
    if total_blocks <= 1:
        return 1.0
    x = pos_idx / (total_blocks - 1)  # normalized [0.0, 1.0]
    # Symmetric parabola peaking at 0.0 and 1.0, dipping at 0.5
    return 0.45 + 0.55 * (4.0 * (x - 0.5) ** 2)


def assemble_ordered(blocks: list[ContextBlock]) -> list[ContextBlock]:
    """Order by volatility ascending (static prefix first, dynamic query last)."""
    return sorted(blocks, key=lambda b: (b.volatility, b.name))


turn1 = [
    ContextBlock("sys_prompt", "system", 450, 0, "You are a backend SRE assistant."),
    ContextBlock("tool_schemas", "tools", 800, 0, "tools=[probe, restart, query_logs]"),
    ContextBlock("user_profile", "memory", 150, 1, "env=prod-eu, sla=99.95%"),
    ContextBlock("rag_runbook", "retrieval", 600, 2, "Runbook: check gateway 502 upstream."),
    ContextBlock("user_query", "user", 80, 2, "Gateway returns 502. What should I check?"),
]

turn2_ordered = [
    turn1[0],
    turn1[1],
    turn1[2],
    ContextBlock("rag_runbook", "retrieval", 520, 2, "Runbook: auth-svc cert expiry causes 502."),
    ContextBlock("turn1_history", "history", 210, 2, "Assistant: Probing gateway -> auth-svc."),
    ContextBlock("user_query", "user", 90, 2, "auth-svc says cert expired. Next step?"),
]

# Bad ordering: puts dynamic query/retrieval BEFORE static system/tools
turn1_bad = [turn1[3], turn1[4], turn1[0], turn1[1], turn1[2]]
turn2_bad = [turn2_ordered[3], turn2_ordered[5], turn2_ordered[0], turn2_ordered[1], turn2_ordered[2], turn2_ordered[4]]

ordered_t1 = assemble_ordered(turn1)
ordered_t2 = assemble_ordered(turn2_ordered)

good_hit = cache_prefix_tokens(ordered_t1, ordered_t2)
bad_hit = cache_prefix_tokens(turn1_bad, turn2_bad)
total_t2 = sum(b.tokens for b in ordered_t2)

print(f"Turn 2 total tokens: {total_t2}")
print(f"Static-first prefix cache hit: {good_hit} / {total_t2} ({good_hit / total_t2:.1%})")
print(f"Dynamic-first prefix cache hit: {bad_hit} / {total_t2} ({bad_hit / total_t2:.1%})")
print("\nPosition attention weights (ordered Turn 2):")
for idx, blk in enumerate(ordered_t2):
    w = u_shaped_attention_weight(idx, len(ordered_t2))
    print(f"  pos={idx} ({blk.name:<14}, vol={blk.volatility}): weight={w:.3f}")
```

**Observed output:**

```text
Turn 2 total tokens: 2220
Static-first prefix cache hit: 1400 / 2220 (63.1%)
Dynamic-first prefix cache hit: 0 / 2220 (0.0%)

Position attention weights (ordered Turn 2):
  pos=0 (sys_prompt    , vol=0): weight=1.000
  pos=1 (tool_schemas  , vol=0): weight=0.648
  pos=2 (user_profile  , vol=1): weight=0.472
  pos=3 (rag_runbook   , vol=2): weight=0.472
  pos=4 (turn1_history , vol=2): weight=0.648
  pos=5 (user_query    , vol=2): weight=1.000
```

## Common mistakes and debugging

- **Injecting current timestamp or request UUID into the system prompt**: Putting `Current time: 2026-12-31T03:52:13Z` at line 1 of the system prompt breaks the byte-identical prefix on every single request, dropping KV-cache hits to `0%`. Move volatile metadata to the user message or a late turn block.
- **Re-sorting tool schemas or JSON keys across turns**: Even if the tool definitions did not change semantically, serializing a Python `dict` with inconsistent key order or dynamically filtering tool lists per turn invalidates the prefix cache from the tool block onward.
- **Dumping 15 retrieved documents before the question without ranking**: Putting the highest-signal document at index `7` of `15` places it right in the bottom of the U-shaped attention trough. Place highest-relevance evidence near the end (just before the query) or at the start of the retrieval block, and keep the block small.

## Interview practice

1. **Why does putting a per-request `trace_id` or timestamp at the top of the system prompt hurt both latency and cost?**
   <details>
   <summary>Model Answer</summary>

   Prompt/KV caching matches an exact token prefix starting from index `0`. Any single changed token at the start invalidates the entire downstream prefix, forcing the inference engine to recompute prefill attention for the whole system prompt, tool schemas, and history on every call.
   </details>

2. **What is the "lost in the middle" phenomenon, and how should it influence context layout?**
   <details>
   <summary>Model Answer</summary>

   Models recall information at the beginning (primacy) and end (recency) of a long context significantly better than information in the middle. Therefore, invariant rules belong at the very beginning (`system`), the active query and immediate constraints belong at the very end (`user`), and middle sections (`retrieval`, `history`) should be tightly budgeted and ranked rather than bloated.
   </details>

> [!cheatsheet] Context Anatomy & Ordering — Quick Reference
> - **Canonical order (least volatile → most volatile):** `System Prompt` → `Tool Schemas` → `Long-Term Memory` → `Retrieved Context` → `History` → `Current User Query`.
> - **Cache rule:** Never put timestamps, random IDs, or per-turn retrieval ahead of static instructions.
> - **Attention rule:** Primacy (start) and recency (end) beat the middle; keep middle blocks concise and ranked.

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Context Anatomy & Ordering Quiz](/practice/quiz/genai-24-00-what-goes-into-a-context-and-why-order-matters/).

<details>
<summary><strong>1. Which context block should appear first (starting at token 0) in a multi-turn agent?</strong></summary>

The static system prompt (followed by static tool schemas), because keeping invariant tokens at the front maximizes KV-cache prefix reuse across turns.
</details>

<details>
<summary><strong>2. What happens to prefix caching if you insert a 20-token dynamic timestamp at the start of the system prompt?</strong></summary>

The prefix match breaks at token 0, causing a 0% KV-cache hit for the entire prompt on every request.
</details>

<details>
<summary><strong>3. Where does the "lost in the middle" effect predict recall will be lowest?</strong></summary>

In the middle positions of a long context window, between the primacy region (start) and recency region (end).
</details>

<details>
<summary><strong>4. Why are tool schemas grouped right after the system prompt rather than after conversation history?</strong></summary>

Tool schemas are usually static across turns in a session; placing them before dynamic history keeps them inside the cached prefix.
</details>

<details>
<summary><strong>5. True or False: Context engineering is only about rewording the system prompt for clarity.</strong></summary>

False. Context engineering is the systems discipline of budgeting, selecting, ordering, compacting, offloading, and evaluating every token sent to the model.
</details>

<details>
<summary><strong>6. In the worked example, why did `user_query` receive an attention weight of `1.000`?</strong></summary>

Because it sits at the final position (`pos=5`), benefiting from maximum recency attention right before generation begins.
</details>

## References

- [Anthropic Engineering: Effective context engineering for AI agents](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- [Liu et al. (2023): Lost in the Middle: How Language Models Use Long Contexts (arXiv:2307.03172)](https://arxiv.org/abs/2307.03172)
- [Anthropic Docs: Prompt caching](https://docs.anthropic.com/en/docs/build-with-claude/prompt-caching)
- [OpenAI Docs: Prompt Caching](https://platform.openai.com/docs/guides/prompt-caching)

## Summary

A context window is an ordered, finite resource shared by six functional blocks. Ordering those blocks from least volatile (`system`, `tools`) to most volatile (`history`, `user_query`) preserves KV-cache prefix hits while aligning critical instructions and the active task with the high-attention start and end of the window.

---

Next: [Context Budgets and Token Accounting](../01-context-budgets-and-token-accounting/README.md) · Track overview: [Track: Context Engineering](../README.md)
