# Context Budgets and Token Accounting

**Track 24: Context Engineering · Lesson 2 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **Input + output + safety margin must fit inside `context_limit`.** If you forget to reserve `output_reserve` tokens, the model either gets truncated mid-answer or the API rejects the request with a context-length error.
> 2. **Count every part, not just user text.** System instructions, JSON tool schemas, message framing tokens, memory, retrieved chunks, and history all consume the same budget.
> 3. **Use deterministic priority-based eviction.** When requested tokens exceed `input_budget`, drop low-priority old history and tail retrieval chunks first—never silently slice the system prompt or the current user query.
> 4. **Leave a safety margin.** Tokenizer heuristics (`~4 chars/token`) drift on code, JSON, and non-English text; a `3–5%` margin prevents off-by-one API rejections.

> [!key]
> **A context budget is a hard invariant: `input_budget = context_limit - output_reserve - safety_margin`, enforced in code by priority-ordered eviction before the API call is made.**

<!-- play: genai-context-window -->

## Why this matters

Without explicit token accounting, multi-turn agents fail in two predictable ways: either they crash with `400 context_length_exceeded` when a long history meets a large retrieval payload, or they silently truncate the end of the prompt (often the current user query or formatting instructions). Even worse, if you fill `99%` of an `8,192`-token window with input, the model has almost no room left to generate a response.

This lesson covers:
- **Counting what each part costs**: accounting for system, tools, memory, retrieval, history, and output reserve.
- **Setting a budget per part**: defining `input_budget` and per-section caps before assembly.
- **What to cut first**: priority tiers that protect pinned invariants while evicting stale or low-value items deterministically.

## How it works

### The budget equation and eviction pipeline

```mermaid
flowchart TD
    L["context_limit (e.g. 8192)"] --> R["Subtract output_reserve (1024)\n& safety_margin (256)"]
    R --> B["input_budget = 6912 tokens"]
    B --> P0["Pack Priority 0 (Pinned):\nSystem, Tools, Current Query"]
    P0 --> Check{"Fits in\ninput_budget?"}
    Check -- "No" --> Err["Fail fast: pinned overflow"]
    Check -- "Yes" --> Pack["Pack Priority 1 -> 2 -> 3\nuntil budget full"]
    Pack --> Drop["Evict remaining low-priority items"]
```

### Concrete worked example: an `8,192`-token window under pressure

Suppose a model has `context_limit = 8,192`. We reserve `1,024` tokens for the model's reply (`output_reserve`) and `256` tokens as a `safety_margin` for tokenizer framing overhead:

$$\text{input\_budget} = 8192 - 1024 - 256 = 6912\text{ tokens}$$

Now suppose the candidate blocks for Turn 10 total `9,530` tokens—an overflow of `2,618` tokens:
- **Priority 0 (Pinned — `1,950` tokens):** `sys_core` (`620`), `tool_schemas` (`1,150`), `current_query` (`180`). Always kept.
- **Priority 1 (High — `2,780` tokens):** `user_prefs` (`240`), `turn_9_recent` (`780`), `turn_8_recent` (`810`), `chunk_top1` (`950`). Running total: `4,730` tokens.
- **Priority 2 (Medium — `1,810` tokens):** `chunk_top3` (`890`), `chunk_top2` (`920`). Running total: `6,540` tokens (`372` tokens of headroom left).
- **Priority 3 (Low — `2,990` tokens):** `chunk_top4` (`840`), `turn_2_old` (`1,050`), `turn_1_old` (`1,100`). None fit in the remaining `372` tokens, so all three are cleanly evicted.

Instead of crashing or slicing mid-JSON, the assembler sends `6,540` tokens and guarantees `1,024` tokens for the answer.

## Build it step by step

Run this pure-Python 3 script to implement `BudgetConfig` and `allocate_with_eviction`, and observe how `9,530` requested tokens are packed into `6,912` available input tokens.

```python
from dataclasses import dataclass


@dataclass
class SectionItem:
    section: str
    item_id: str
    tokens: int
    priority: int  # 0 = pinned (never drop), 1 = high, 2 = medium, 3 = low


@dataclass
class BudgetConfig:
    context_limit: int
    output_reserve: int
    safety_margin: int

    @property
    def input_budget(self) -> int:
        return self.context_limit - self.output_reserve - self.safety_margin


def estimate_tokens(text: str) -> int:
    """Deterministic ~4 chars/token heuristic with 10% overhead for punctuation/whitespace."""
    return max(1, int(len(text) / 3.6 + 0.999))


def allocate_with_eviction(items: list[SectionItem], cfg: BudgetConfig) -> tuple[list[SectionItem], list[SectionItem], int]:
    """Keep all priority-0 items, then pack higher-priority items until input_budget is full."""
    pinned = [x for x in items if x.priority == 0]
    flexible = [x for x in items if x.priority > 0]

    used = sum(x.tokens for x in pinned)
    if used > cfg.input_budget:
        raise ValueError(f"Pinned items ({used}) exceed input budget ({cfg.input_budget})")

    kept = list(pinned)
    dropped = []
    # Sort by priority ascending (1 before 2 before 3), then smaller tokens first to pack tightly
    for item in sorted(flexible, key=lambda x: (x.priority, x.tokens)):
        if used + item.tokens <= cfg.input_budget:
            kept.append(item)
            used += item.tokens
        else:
            dropped.append(item)
    return kept, dropped, used


cfg = BudgetConfig(context_limit=8192, output_reserve=1024, safety_margin=256)
candidates = [
    SectionItem("system", "sys_core", 620, priority=0),
    SectionItem("tools", "tool_schemas", 1150, priority=0),
    SectionItem("user", "current_query", 180, priority=0),
    SectionItem("memory", "user_prefs", 240, priority=1),
    SectionItem("history", "turn_9_recent", 780, priority=1),
    SectionItem("history", "turn_8_recent", 810, priority=1),
    SectionItem("retrieval", "chunk_top1", 950, priority=1),
    SectionItem("retrieval", "chunk_top2", 920, priority=2),
    SectionItem("retrieval", "chunk_top3", 890, priority=2),
    SectionItem("history", "turn_1_old", 1100, priority=3),
    SectionItem("history", "turn_2_old", 1050, priority=3),
    SectionItem("retrieval", "chunk_top4", 840, priority=3),
]

total_requested = sum(x.tokens for x in candidates)
kept, dropped, used = allocate_with_eviction(candidates, cfg)

print(f"Context limit={cfg.context_limit}, Output reserve={cfg.output_reserve}, Margin={cfg.safety_margin}")
print(f"Available input budget: {cfg.input_budget} tokens")
print(f"Total requested: {total_requested} tokens (overflow: {total_requested - cfg.input_budget})")
print(f"Kept ({len(kept)} items, {used} tokens): {[x.item_id for x in kept]}")
print(f"Dropped ({len(dropped)} items, {sum(x.tokens for x in dropped)} tokens): {[x.item_id for x in dropped]}")
print(f"Headroom remaining: {cfg.input_budget - used} tokens")
```

**Observed output:**

```text
Context limit=8192, Output reserve=1024, Margin=256
Available input budget: 6912 tokens
Total requested: 9530 tokens (overflow: 2618)
Kept (9 items, 6540 tokens): ['sys_core', 'tool_schemas', 'current_query', 'user_prefs', 'turn_9_recent', 'turn_8_recent', 'chunk_top1', 'chunk_top3', 'chunk_top2']
Dropped (3 items, 2990 tokens): ['chunk_top4', 'turn_2_old', 'turn_1_old']
Headroom remaining: 372 tokens
```

## Common mistakes and debugging

- **Forgetting `output_reserve` in the budget**: If `context_limit = 8,192` and you allow `8,100` input tokens, the model can only emit `92` tokens before hitting the ceiling—truncating JSON outputs mid-object.
- **Using `len(text) // 4` on dense JSON or code**: Minified JSON, UUIDs, and symbols tokenize closer to `2.5–3.2` characters per token. Always test with your model's real tokenizer (e.g., `tiktoken` or provider `count_tokens` API) or keep a conservative `safety_margin`.
- **Counting only message `content` strings**: Chat formats wrap every message in role/delimiter tokens (e.g., `<|im_start|>assistant\n...<|im_end|>`) and tool schemas serialize JSON keys. Account for `~4–10` framing tokens per message.

## Interview practice

1. **How do you compute the safe `input_budget` for a model with a `128,000`-token window if you expect up to `4,096` output tokens?**
   <details>
   <summary>Model Answer</summary>

   Subtract both `output_reserve` (`4,096`) and a `safety_margin` (e.g., `2,048`–`4,096` tokens for framing/tokenizer drift) from `128,000`, giving an `input_budget` around `120,000–121,856` tokens. Never budget `100%` of the window for input.
   </details>

2. **Why is priority-tiered eviction better than naive FIFO truncation of the message list?**
   <details>
   <summary>Model Answer</summary>

   Naive FIFO truncation can accidentally drop the system prompt, tool schemas, or pinned user constraints if they sit at the front of the list, or drop high-value retrieved evidence while keeping noisy middle turns. Priority-tiered eviction guarantees Priority 0 invariants are never dropped and cuts low-utility items first.
   </details>

> [!cheatsheet] Context Budgets & Token Accounting — Quick Reference
> - **Formula:** `input_budget = context_limit - output_reserve - safety_margin`.
> - **Eviction order (cut first → last):** Oldest unpinned turns → tail retrieval chunks → verbose tool outputs → recent turns → pinned invariants (never cut).
> - **Accounting rule:** Include system prompt, tool schemas, memory, retrieval, history, and per-message framing overhead.

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Context Budgets & Token Accounting Quiz](/practice/quiz/genai-24-01-context-budgets-and-token-accounting/).

<details>
<summary><strong>1. If <code>context_limit = 8192</code>, <code>output_reserve = 1024</code>, and <code>safety_margin = 256</code>, what is <code>input_budget</code>?</strong></summary>

`6,912` tokens (`8192 - 1024 - 256`).
</details>

<details>
<summary><strong>2. What should happen if Priority 0 (pinned) items alone exceed <code>input_budget</code>?</strong></summary>

Fail fast with an explicit configuration/budget error rather than silently truncating the system prompt or current user query.
</details>

<details>
<summary><strong>3. Which items are evicted first when <code>total_requested &gt; input_budget</code>?</strong></summary>

Lowest-priority items (Priority 3), such as old unpinned history turns and low-ranked tail retrieval chunks.
</details>

<details>
<summary><strong>4. Why does a `4 chars/token` heuristic underestimate token count on JSON tool outputs?</strong></summary>

Punctuation, brackets, quotes, and UUIDs split into more tokens per character than plain English prose, often averaging `2.5–3.2` chars/token.
</details>

<details>
<summary><strong>5. True or False: Tool schemas do not count against the model's context window because they are passed in a separate API parameter.</strong></summary>

False. Providers serialize tool definitions into the prompt tokens, so they consume part of `context_limit`.
</details>

<details>
<summary><strong>6. What is the purpose of <code>safety_margin</code> in <code>BudgetConfig</code>?</strong></summary>

To absorb message-framing tokens and estimation drift between local token heuristics and the provider's exact tokenizer.
</details>

## References

- [OpenAI Docs: Managing tokens and context windows](https://platform.openai.com/docs/guides/text-generation)
- [Anthropic Docs: Context windows](https://docs.anthropic.com/en/docs/build-with-claude/context-windows)
- [tiktoken: Fast BPE tokeniser for OpenAI models](https://github.com/openai/tiktoken)

## Summary

Token accounting turns context assembly from guesswork into a deterministic budget problem. By reserving `output_reserve` and `safety_margin` up front and evicting lower-priority items before making the API call, you prevent silent truncation, output starvation, and `context_length_exceeded` failures.

---

Previous: [What Goes into a Context, and Why Order Matters](../00-what-goes-into-a-context-and-why-order-matters/README.md) · Next: [Selecting and Ranking What to Include](../02-selecting-and-ranking-what-to-include/README.md) · Track overview: [Track: Context Engineering](../README.md)
