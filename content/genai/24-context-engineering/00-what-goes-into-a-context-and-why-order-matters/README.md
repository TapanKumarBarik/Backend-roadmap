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

Prompt engineering focuses on *what words* you write in a single static template. Context engineering focuses on *what tokens* enter the model's window on turn `t` of a multi-turn, tool-using, retrieval-augmented system—and in *what exact byte order* they are serialized.

This lesson establishes the foundation for Track 24. It covers:
- **The parts of a context**: the six distinct functional blocks that share a model's input window and how their volatility differs.
- **KV-cache prefix alignment**: why token index `0` is the anchor for prefill reuse, and how a single dynamic byte early in the prompt destroys cache hit rates.
- **Position and attention effects**: why token order governs **model accuracy** (primacy, recency, and the U-shaped middle dip) alongside latency and cost.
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
1. **System Prompt (`volatility = 0`)**: Persona, safety rules, output schema, and invariant domain constraints. Changes only on deploy.
2. **Tool Schemas (`volatility = 0`)**: JSON Schema definitions for callable functions. Providers serialize these into the prompt prefix; keeping the list and key order fixed preserves cache alignment across every turn in a session.
3. **Long-Term Memory (`volatility = 1`)**: User environment, preferences, and durable project facts (`env=prod-eu`). Usually stable within a session, changing only when explicitly updated.
4. **Retrieved Chunks (`volatility = 2`)**: Per-query RAG evidence. Changes whenever the user asks a new question.
5. **Conversation & Tool History (`volatility = 2`)**: Append-only turn transcript (or compacted summary + recent turns). If you append new turns strictly at the end of history rather than mutating earlier turns, even older history can remain cached across turns.
6. **Current User Query (`volatility = 2`)**: The active instruction and immediate constraints. Always last so it receives maximum recency attention.

### How KV-cache prefix matching works across turns

During the **prefill** phase of LLM inference, the model computes Key (`K`) and Value (`V`) attention tensors for every input token. Because causal self-attention is strictly left-to-right, the `K` and `V` tensors for token `i` depend *only* on tokens `0..i`—never on tokens `i+1..N`. Inference engines exploit this property by caching `(K, V)` blocks keyed by their exact token prefix from index `0`.

```mermaid
flowchart TD
    T1["Turn 1: Sys (450) | Tools (800) | Mem (150) | RAG_A (600) | Q1 (80)"] --> C["KV Cache Stores Prefix:\nSys + Tools + Mem (1,400 tok)"]
    C --> T2Good["Turn 2 (Static-First):\nSys + Tools + Mem + RAG_B + H1 + Q2"]
    C --> T2Bad["Turn 2 (Dynamic-First):\nRAG_B + Q2 + Sys + Tools + Mem + H1"]
    T2Good --> Hit["Prefix Match = 1,400 tok (63.1%)\nOnly 820 tok prefilled"]
    T2Bad --> Miss["Mismatch at token 0!\nPrefix Match = 0 tok (0.0%)\nAll 2,220 tok prefilled"]
```

If Turn 2 mutates even **one token** at position `10` (for example, updating a `current_time` string in the system prompt), tokens `10..2220` have different attention keys and values downstream. The engine cannot reuse `tool_schemas` or `user_profile` even though their text did not change—the cache hit drops from `1,400` tokens to `10` tokens (or `0` if block-aligned).

### Attention recall: primacy, recency, and the U-shaped curve

Empirical benchmarks (such as *Lost in the Middle*, Liu et al., 2023) demonstrate that transformer accuracy on multi-document QA and instruction following is **not uniform** across positions:
- **Primacy effect (positions `0%–15%`)**: Tokens near the start of the window receive disproportionately strong attention, making the start ideal for global rules and output formats.
- **Recency effect (positions `85%–100%`)**: Tokens right before generation begins receive peak attention, making the end ideal for the active user query, latest tool error, and immediate constraints.
- **Middle trough (positions `20%–80%`)**: Facts buried in the middle of a `16K`–`128K` window suffer the steepest recall drop. Therefore, retrieved documents and old history in the middle must be **ranked, deduplicated, and kept concise**—never dumped raw.

### Provider KV-cache mechanics: block alignment and minimum thresholds

In production, inference engines (such as vLLM Automatic Prefix Caching, SGLang RadixAttention, Anthropic Prompt Caching, and OpenAI Prompt Caching) do not hash individual tokens—they hash **fixed-size token blocks** (typically `16`–`128` tokens per KV page) and often require a **minimum prefix length** (commonly `1,024` tokens) before caching activates:
- **Block-boundary alignment**: If your `sys_prompt` is `450` tokens and `tool_schemas` is `800` tokens (`1,250` tokens total), a `128`-token block engine caches `9` full blocks (`1,152` tokens) and recomputes only the trailing partial block plus dynamic blocks.
- **Session-stable memory (`volatility = 1`)**: Placing `user_profile` right after `tool_schemas` extends the cached prefix to `1,400` tokens across turns in the same session, provided `user_profile` is not mutated mid-session.
- **Cache TTL and eviction**: Cached KV blocks live in GPU HBM or host RAM with an idle TTL (often `5–10` minutes on hosted APIs). High-frequency multi-turn agent loops hit the cache repeatedly within seconds, making prefix alignment one of the highest-leverage optimizations in agent engineering.

### Observability: telemetry for context ordering

To catch ordering and cache regressions in production, log these four metrics on every LLM call:
- **`prefix_cache_hit_rate` (`cached_tokens / prompt_tokens`)**: Should stay above `50%` on multi-turn sessions; a sudden drop to `0%` indicates a volatile token leaked into the static prefix.
- **`static_prefix_tokens`**: Must remain constant across deploys unless `system_prompt` or `tool_schemas` intentionally changed.
- **`middle_block_ratio` (`(retrieval_tokens + history_tokens) / prompt_tokens`)**: When middle blocks exceed `70%` of the prompt, recall on early rules degrades sharply.
- **`first_mismatch_block`**: Track which block broke the prefix cache between turn `t-1` and turn `t` (should be `rag_runbook` or `turn_history`, never `sys_prompt` or `tool_schemas`).

### Decision guide: where common data items belong

| Data Item | Target Block | Volatility | Cache Impact if Misplaced at Token `0` |
| :--- | :--- | :--- | :--- |
| **System persona & safety rules** | `1. System Prompt` | Static (`0`) | N/A (belongs at token `0`) |
| **Tool JSON schemas** | `2. Tool Schemas` | Static (`0`) | Breaks if filtered or re-sorted per turn |
| **User subscription tier / region** | `3. Long-Term Memory` | Session-stable (`1`) | Breaks cross-user sharing if placed before `system` |
| **Per-query RAG chunks** | `4. Retrieved Chunks` | Per-query (`2`) | Drops cache hit to `0%` on every query |
| **Past user/assistant turns** | `5. History` | Append-only (`2`) | Breaks cache if mutated retroactively |
| **Current UTC timestamp / `trace_id`** | `6. Current User Query` | Every turn (`2`) | Drops cache hit to `0%` if put on line `1` of `system` |
| **1-line JSON format reminder** | `6. Current User Query` | Static/trailing (`2`) | Safe at end; reinforces formatting via recency |

### Concrete worked example: ordering a 3-turn SRE agent

Suppose an SRE agent has a `2,220`-token prompt on Turn 2:
- `sys_prompt`: `450` tokens (static)
- `tool_schemas`: `800` tokens (static)
- `user_profile` (memory): `150` tokens (session-stable)
- `rag_runbook` (retrieved): `520` tokens (changes per query)
- `turn1_history`: `210` tokens (appended after Turn 1)
- `user_query`: `90` tokens (changes every turn)

Compare two assembly orders on Turn 2:
- **Static-first (`sys_prompt -> tool_schemas -> user_profile -> rag_runbook -> turn1_history -> user_query`)**: The first `450 + 800 + 150 = 1,400` tokens are byte-for-byte identical to Turn 1. Prefix cache hit = `1,400 / 2,220` (`63.1%`). Both `sys_prompt` (position `0`) and `user_query` (position `5`) sit at the peaks of the U-shaped attention curve (`mean critical attention = 1.000`).
- **Dynamic-first (`rag_runbook -> user_query -> sys_prompt -> ...`)**: Token `0` already differs from Turn 1 because `rag_runbook` changed. Prefix cache hit = `0 / 2,220` (`0.0%`). Worse, `sys_prompt` and `user_query` are pushed toward the middle (`mean critical attention = 0.560`).

### Context ordering strategies: comparison matrix

| Ordering Strategy | Time-to-First-Token (TTFT) | KV-Cache Prefix Hit | Attention Recall on Critical Rules | Input Token Cost (Multi-Turn) | Best For |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Static-first (Canonical)** | Low (cached prefill skipped) | High (`55%–85%` on turns 2+) | High (system at start, query at end) | Low (cached tokens billed at `10%–25%` rate) | Multi-turn agents, tool-calling loops |
| **Dynamic-first (Naive)** | High (full prefill every turn) | `0%` (invalidated at token 0) | Low (`sys_prompt` pushed to middle) | High (`100%` uncached prefill every turn) | Broken prototypes (anti-pattern) |
| **Append-only History + Static Prefix** | Very low on long chats | Very high (`80%+` until compaction) | Medium-high (risk of middle bloat) | Lowest until window fills | Long Q&A sessions without heavy RAG |
| **Sandwich (Static Prefix + End Reminder)** | Low (prefix still cached) | High (reminder is at the end) | Highest (reinforces rules via recency) | Slightly higher (`+30–80` tokens/turn) | Strict JSON/safety constraints on `32K+` prompts |

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical):**
> A support-triage agent runs `20,000` sessions/day, averaging `6` turns/session. Each turn sends `3,200` tokens of `system + tools` and `1,800` tokens of `retrieval + history + query` (`5,000` tokens/turn).
> - **Failure symptom:** Latency spikes (`TTFT > 2.4s`) and input bills are `3.1x` higher than budgeted, despite enabling provider prompt caching.
> - **Root cause:** A middleware helper prepends `[request_id=req_98a2f | utc=2026-12-30T14:22:01Z]` to line 1 of `system_prompt` for tracing. Because those `18` tokens sit at index `0`, every turn misses the cache (`0 / 5,000` cached).
> - **Token math:** Over `6` turns, uncached input = `6 * 5,000 = 30,000` full-price tokens/session (`600M` tokens/day). Moving `request_id` and `utc` into a trailing metadata tag in `user_query` restores `3,200` cached tokens on turns `2–6` (`5 * 3,200 = 16,000` cached tokens/session), cutting uncached prefill compute by `53.3%` (`30,000 -> 14,000` uncached tokens/session) with zero loss of trace metadata.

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

Run this pure-Python 3 script to build `PromptAssembler`, simulate a 3-turn SRE agent comparing `static_first` vs. `dynamic_first` ordering, compute KV-cache prefix hits and U-shaped critical-attention scores, and verify edge cases (single-block prompts, empty history, timestamp injection at index `0`, and tool-schema re-serialization).

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class ContextBlock:
    name: str
    role: str  # "system", "tools", "memory", "retrieval", "history", "user"
    tokens: int
    volatility: int  # 0 = static, 1 = session-stable, 2 = turn-dynamic
    content: str


@dataclass(frozen=True)
class CacheReport:
    hit_tokens: int
    total_tokens: int
    hit_rate: float
    first_mismatch_block: str | None


class PromptAssembler:
    """Assembles context blocks and measures KV-cache prefix hits and position attention."""

    @staticmethod
    def assemble(blocks: list[ContextBlock], strategy: str = "static_first") -> list[ContextBlock]:
        if strategy == "static_first":
            return sorted(blocks, key=lambda b: (b.volatility, b.role != "system", b.name))
        if strategy == "dynamic_first":
            return sorted(blocks, key=lambda b: (-b.volatility, b.name))
        raise ValueError(f"Unknown strategy: {strategy}")

    @staticmethod
    def measure_prefix_cache(
        prev_blocks: list[ContextBlock], curr_blocks: list[ContextBlock]
    ) -> CacheReport:
        hit = 0
        mismatch: str | None = None
        for a, b in zip(prev_blocks, curr_blocks):
            if a.name == b.name and a.content == b.content and a.tokens == b.tokens:
                hit += a.tokens
            else:
                mismatch = b.name
                break
        if mismatch is None and len(curr_blocks) > len(prev_blocks):
            mismatch = curr_blocks[len(prev_blocks)].name
        total = sum(b.tokens for b in curr_blocks)
        rate = (hit / total) if total > 0 else 0.0
        return CacheReport(hit, total, rate, mismatch)

    @staticmethod
    def u_shaped_attention_weight(pos_idx: int, total_blocks: int) -> float:
        """Model the U-shaped position effect: primacy (start) and recency (end) > middle."""
        if total_blocks <= 1:
            return 1.0
        x = pos_idx / (total_blocks - 1)
        return 0.45 + 0.55 * (4.0 * (x - 0.5) ** 2)

    @classmethod
    def mean_critical_attention(
        cls, blocks: list[ContextBlock], critical_names: set[str]
    ) -> float:
        weights = [
            cls.u_shaped_attention_weight(idx, len(blocks))
            for idx, b in enumerate(blocks)
            if b.name in critical_names
        ]
        return sum(weights) / len(weights) if weights else 0.0


def run_simulation() -> None:
    turn1 = [
        ContextBlock("sys_prompt", "system", 450, 0, "You are a backend SRE assistant."),
        ContextBlock("tool_schemas", "tools", 800, 0, "tools=[probe, restart, query_logs]"),
        ContextBlock("user_profile", "memory", 150, 1, "env=prod-eu, sla=99.95%"),
        ContextBlock("rag_runbook", "retrieval", 600, 2, "Runbook: check gateway 502 upstream."),
        ContextBlock("user_query", "user", 80, 2, "Gateway returns 502. What should I check?"),
    ]
    turn2 = [
        turn1[0],
        turn1[1],
        turn1[2],
        ContextBlock("rag_runbook", "retrieval", 520, 2, "Runbook: auth-svc cert expiry causes 502."),
        ContextBlock("turn1_history", "history", 210, 2, "Assistant: Probing gateway -> auth-svc."),
        ContextBlock("user_query", "user", 90, 2, "auth-svc says cert expired. Next step?"),
    ]
    turn3 = [
        turn1[0],
        turn1[1],
        turn1[2],
        ContextBlock("rag_runbook", "retrieval", 480, 2, "Runbook: rotate_cert --svc auth-svc."),
        ContextBlock("turn1_history", "history", 210, 2, "Assistant: Probing gateway -> auth-svc."),
        ContextBlock("turn2_history", "history", 240, 2, "Assistant: Verified cert expired 2h ago."),
        ContextBlock("user_query", "user", 75, 2, "Rotate the cert and confirm 200 OK."),
    ]

    assembler = PromptAssembler()
    s1 = assembler.assemble(turn1, "static_first")
    s2 = assembler.assemble(turn2, "static_first")
    s3 = assembler.assemble(turn3, "static_first")

    d1 = assembler.assemble(turn1, "dynamic_first")
    d2 = assembler.assemble(turn2, "dynamic_first")

    rep_s2 = assembler.measure_prefix_cache(s1, s2)
    rep_s3 = assembler.measure_prefix_cache(s2, s3)
    rep_d2 = assembler.measure_prefix_cache(d1, d2)

    print(f"Static-first Turn 2 cache: {rep_s2.hit_tokens}/{rep_s2.total_tokens} ({rep_s2.hit_rate:.1%}), first_miss={rep_s2.first_mismatch_block}")
    print(f"Static-first Turn 3 cache: {rep_s3.hit_tokens}/{rep_s3.total_tokens} ({rep_s3.hit_rate:.1%}), first_miss={rep_s3.first_mismatch_block}")
    print(f"Dynamic-first Turn 2 cache: {rep_d2.hit_tokens}/{rep_d2.total_tokens} ({rep_d2.hit_rate:.1%}), first_miss={rep_d2.first_mismatch_block}")

    crit = {"sys_prompt", "user_query"}
    print(f"Mean critical attention (static_first Turn 2): {assembler.mean_critical_attention(s2, crit):.3f}")
    print(f"Mean critical attention (dynamic_first Turn 2): {assembler.mean_critical_attention(d2, crit):.3f}")

    # Unit tests for edge cases
    assert assembler.u_shaped_attention_weight(0, 1) == 1.0
    assert assembler.measure_prefix_cache([], s1).hit_tokens == 0

    # Edge case: timestamp in sys_prompt breaks cache at token 0
    s1_ts = [ContextBlock("sys_prompt", "system", 450, 0, "time=10:00Z; SRE assistant.")] + s1[1:]
    s2_ts = [ContextBlock("sys_prompt", "system", 450, 0, "time=10:01Z; SRE assistant.")] + s2[1:]
    ts_rep = assembler.measure_prefix_cache(s1_ts, s2_ts)
    assert ts_rep.hit_tokens == 0 and ts_rep.first_mismatch_block == "sys_prompt"

    # Edge case: re-serializing tool schemas preserves sys_prompt (450) but breaks at tools
    s2_reordered_tools = [s2[0], ContextBlock("tool_schemas", "tools", 800, 0, "tools=[query_logs, probe, restart]")] + s2[2:]
    tool_rep = assembler.measure_prefix_cache(s1, s2_reordered_tools)
    assert tool_rep.hit_tokens == 450 and tool_rep.first_mismatch_block == "tool_schemas"
    print("All assertions passed.")


if __name__ == "__main__":
    run_simulation()
```

**Observed output:**

```text
Static-first Turn 2 cache: 1400/2220 (63.1%), first_miss=rag_runbook
Static-first Turn 3 cache: 1400/2405 (58.2%), first_miss=rag_runbook
Dynamic-first Turn 2 cache: 0/2220 (0.0%), first_miss=rag_runbook
Mean critical attention (static_first Turn 2): 1.000
Mean critical attention (dynamic_first Turn 2): 0.560
All assertions passed.
```

### Extending this prototype to production

- **Walkthrough of `PromptAssembler`**:
  - `assemble()` sorts blocks by `(volatility, role != "system", name)`, guaranteeing `system` (`0`) precedes `tools` (`0`), `memory` (`1`), and `retrieval`/`history`/`user` (`2`).
  - `measure_prefix_cache()` walks `zip(prev_blocks, curr_blocks)` from index `0` and stops at the first mismatch, mirroring how causal KV caches work in production inference engines.
  - `u_shaped_attention_weight()` models the empirical primacy/recency curve (`1.000` at start/end, `0.450` at the midpoint), letting you score where critical blocks land.
- **Replace `tokens: int` estimates with exact tokenizer counts**: Use `tiktoken` or the provider's `count_tokens` endpoint when measuring block boundaries so your static prefix clears the provider's minimum cacheable threshold (e.g., `1,024` tokens).
- **Serialize tool schemas deterministically**: Always emit JSON schemas with `json.dumps(tools, sort_keys=True, separators=(",", ":"))` so Python dict insertion order never shifts a single byte.
- **Monitor `cached_tokens / prompt_tokens` in production**: Log the provider's `usage.prompt_tokens_details.cached_tokens` (or `cache_read_input_tokens`) on every turn; a sudden drop to `0` is an immediate signal of a prefix-order regression.

## Common mistakes and debugging

1. **Injecting current timestamp or request UUID into the system prompt**:
   - *Symptom:* Prompt-caching metrics show `0%` cache read tokens despite a large static system prompt.
   - *Root cause:* Putting `Current time: 2026-12-31T03:52:13Z` at line 1 breaks the byte-identical prefix on every single request.
   - *Fix:* Move volatile metadata (`timestamp`, `trace_id`, `user_locale`) into the final `user_query` block, or pass only a coarse date (`2026-12-31`) if daily granularity suffices.

2. **Re-sorting tool schemas or JSON keys across turns**:
   - *Symptom:* `sys_prompt` hits the cache (`450` tokens), but `tool_schemas` (`800+` tokens) misses on every turn.
   - *Root cause:* Dynamically filtering the tool list per turn or serializing Python `dict` schemas without `sort_keys=True` changes the exact token bytes of the tool block.
   - *Fix:* Keep the tool catalog static for the entire session and serialize schemas deterministically (`json.dumps(..., sort_keys=True)`).

3. **Dumping 15 retrieved documents before the question without ranking**:
   - *Symptom:* The model ignores the single paragraph that directly answers the user's question.
   - *Root cause:* Placing the highest-signal document at index `7` of `15` drops it into the bottom of the U-shaped attention trough.
   - *Fix:* Filter and rank retrieved chunks, keep the block concise, and place the highest-relevance chunk either at the start or immediately before `user_query`.

4. **Mutating earlier conversation turns when appending new tool results**:
   - *Symptom:* Cache hits plateau at `system + tools` even in a 15-turn conversation where history should also be cached.
   - *Root cause:* Re-formatting or injecting timestamps into old turns (`T1..T5`) changes their tokens retroactively.
   - *Fix:* Treat conversation history as append-only between batch compactions so `T1..T(k-1)` stay byte-identical across turns.

5. **Burying critical output-format rules inside retrieved context or old turns**:
   - *Symptom:* As conversations grow past `10,000` tokens, the model stops returning valid JSON or violates a negative constraint ("never run `DROP TABLE`").
   - *Root cause:* Instructions placed in mid-context lose attention weight as middle blocks expand.
   - *Fix:* Pin invariant rules in `System Prompt` (primacy) and optionally echo a 1-line constraint reminder near `user_query` (recency).

## Interview practice

1. **Why does putting a per-request `trace_id` or timestamp at the top of the system prompt hurt both latency and cost?**
   <details>
   <summary>Model Answer</summary>

   Prompt/KV caching matches an exact token prefix starting from index `0`. Any single changed token at the start invalidates the entire downstream prefix, forcing the inference engine to recompute prefill attention for the whole system prompt, tool schemas, and history on every call—increasing Time-to-First-Token (TTFT) and eliminating cached-token billing discounts.
   </details>

2. **What is the "lost in the middle" phenomenon, and how should it influence context layout?**
   <details>
   <summary>Model Answer</summary>

   Models recall information at the beginning (primacy) and end (recency) of a long context significantly better than information in the middle. Therefore, invariant rules belong at the very beginning (`system`), the active query and immediate constraints belong at the very end (`user`), and middle sections (`retrieval`, `history`) should be tightly budgeted and ranked rather than bloated.
   </details>

3. **Why does causal self-attention make KV-cache reuse strictly prefix-based rather than allowing arbitrary substring reuse?**
   <details>
   <summary>Model Answer</summary>

   In causal attention, token `i` attends to all preceding tokens `0..i-1`. If any token before `i` changes, the hidden states—and thus the Key and Value tensors—for token `i` change as well. You can only reuse cached `(K, V)` tensors for a contiguous prefix starting at token `0` where every preceding token is identical.
   </details>

4. **Your agent has 40 tools, but only 5 are relevant to a given turn. Should you dynamically filter the `tools` array per turn?**
   <details>
   <summary>Model Answer</summary>

   Usually no, if you care about prefix caching: changing the `tools` array per turn invalidates the cache for `tools` and everything after it. Instead, keep a compact, static tool catalog (or group tools behind a small meta-tool / `search_tools` pattern) so the prefix stays invariant across turns.
   </details>

5. **How does the "sandwich" pattern mitigate instruction drift in very long prompts (`32K+` tokens)?**
   <details>
   <summary>Model Answer</summary>

   The sandwich pattern keeps the full specification in `System Prompt` (primacy + cacheable prefix) and appends a brief, 1–2 line reminder of critical invariants (such as JSON schema or safety rules) right before or inside `user_query` (recency). That leverages both peaks of the U-shaped attention curve without breaking the static prefix cache.
   </details>

6. **In a multi-turn RAG agent, why should `Retrieved Chunks` come *after* `Long-Term Memory` and *before* `Current User Query`?**
   <details>
   <summary>Model Answer</summary>

   `Long-Term Memory` is session-stable (`volatility = 1`), so placing it before per-query `Retrieved Chunks` (`volatility = 2`) keeps memory inside the cached prefix across turns when memory hasn't changed. Placing `Retrieved Chunks` just before `Current User Query` keeps fresh evidence close to the recency peak.
   </details>

7. **How does KV-cache block alignment affect where you place a dynamic user ID or locale?**
   <details>
   <summary>Model Answer</summary>

   Inference engines cache KV tensors in fixed-size pages (e.g., `16` or `128` tokens) starting at index `0`. Any dynamic token invalidates the block it sits in and every block after it. Therefore, per-user or per-request fields should sit *after* all globally shared static blocks (`system` and `tools`), ideally near the end of the prompt.
   </details>

- **Middle-trough awareness**: Avoid placing single-occurrence critical facts (like a negative constraint *"never restart primary"*) inside `4. Retrieved Chunks` or old `5. History` turns. Keep them in `1. System Prompt` (primacy) or echo them in `6. Current User Query` (recency).

### Production checklist for context ordering

- Place `1. System Prompt` and `2. Tool Schemas` at index `0` and keep them byte-identical across turns.
- Sort JSON tool parameters deterministically (`sort_keys=True`) and keep the tool catalog fixed per session.
- Move `timestamp`, `request_id`, and per-turn state to the trailing `6. Current User Query` block.
- Keep middle blocks (`4. Retrieved Chunks`, `5. History`) concise and ranked so critical rules stay in primacy/recency peaks.
- Verify `cached_tokens / prompt_tokens` in provider usage telemetry after every prompt or middleware change.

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
