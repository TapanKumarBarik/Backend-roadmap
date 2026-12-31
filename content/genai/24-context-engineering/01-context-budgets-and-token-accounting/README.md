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

Budgeting is not just about avoiding API errors—it also governs **cost predictability**, **latency ceilings**, and **signal-to-noise ratio**. A `128K`-token model can technically accept `120,000` input tokens, but filling it with unbudgeted logs slows Time-to-First-Token (TTFT), degrades recall, and multiplies per-turn spend.

This lesson covers:
- **Counting what each part costs**: accounting for system, tools, memory, retrieval, history, message framing overhead, and output reserve.
- **Content-aware token estimation**: why `len(text) // 4` undercounts JSON, code, and UUIDs, and how to size a safety margin.
- **Setting a budget per part**: defining `input_budget` and per-section caps (`section_caps`) before assembly.
- **What to cut first**: priority tiers that protect pinned invariants while evicting stale or low-value items deterministically.

## How it works

### The budget equation and eviction pipeline

Every request must satisfy one hard invariant before serialization:

$$\text{input\_budget} = \text{context\_limit} - \text{output\_reserve} - \text{safety\_margin}$$

```mermaid
flowchart TD
    L["context_limit (e.g. 8192)"] --> R["Subtract output_reserve (1024)\n& safety_margin (256)"]
    R --> B["input_budget = 6912 tokens"]
    B --> P0["Pack Priority 0 (Pinned):\nSystem, Tools, Current Query"]
    P0 --> Check{"Fits in\ninput_budget?"}
    Check -- "No" --> Err["Fail fast: BudgetOverflowError"]
    Check -- "Yes" --> Pack["Sort flexible items (Priority 1 -> 3)"]
    Pack --> Cap{"Section cap &\nglobal budget OK?"}
    Cap -- "Yes" --> Keep["Add to kept & update section_usage"]
    Cap -- "No" --> Drop["Evict item deterministically"]
```

### Per-section caps and priority tiers

Global `input_budget` alone is not enough. Without **per-section caps**, a verbose `retrieval` step can consume `5,000` tokens and starve `history`, leaving the model unable to see what it did two turns ago. Combining **priority tiers** with `section_caps` prevents any single claimant from monopolizing the window:

```mermaid
flowchart LR
    G["Global input_budget = 6,912"] --> P["Pinned (Priority 0): 1,950 tok\n(sys_core + tool_schemas + query)"]
    G --> F["Flexible Pool: 4,962 tok remaining"]
    F --> M["Memory (cap: 500)"]
    F --> R["Retrieval (cap: 2,000)"]
    F --> H["History (unbounded up to pool)"]
```

Notice the two-level check in the allocator:
1. **Priority 0 (Pinned)**: Never dropped. If Priority 0 items alone exceed `input_budget`, raise `BudgetOverflowError` immediately—silent truncation of system instructions or the active user query is never acceptable.
2. **Priorities 1–3 (Flexible)**: Sorted deterministically by `(priority, tokens, item_id)`. An item is admitted only if `section_usage[section] + item.tokens <= section_caps[section]` (when capped) **and** `used + item.tokens <= input_budget`.

### Hidden token consumers: framing, tool schemas, and reasoning tokens

Even experienced teams miscount tokens because three categories are easy to overlook:
1. **Chat-template framing overhead**: Every message in `messages=[...]` is wrapped in role markers and stop tokens (`~4–10` tokens per message). Across a `30`-turn conversation, framing alone consumes `180–300` tokens.
2. **Serialized tool schemas**: Passing `tools=[...]` in an API call injects every function name, description, parameter type, and enum into the prompt. A `15`-tool catalog routinely costs `1,100–2,500` tokens before a single user word is added.
3. **Reasoning / thinking tokens**: For reasoning models that emit hidden chain-of-thought tokens, `output_reserve` must cover *both* internal reasoning tokens and the final visible response, or the model will exhaust `max_completion_tokens` before emitting the final answer.

### Observability: telemetry for token budgets

Track these four budget metrics per request to catch overflow risks before users hit errors:
- **`budget_utilization` (`used_tokens / input_budget`)**: Alert when p95 utilization exceeds `90%`—you are one large tool output away from heavy eviction.
- **`eviction_rate` (`dropped_tokens / requested_tokens`)**: High eviction rates signal that retrieval or history is chronically oversized for the model's window.
- **`estimator_drift` (`abs(estimated_tokens - api_prompt_tokens) / api_prompt_tokens`)**: Compare your local `TokenEstimator` against the provider's reported `usage.prompt_tokens`; if drift exceeds `3%`, widen `safety_margin`.
- **`output_truncation_rate`**: Percentage of responses ending with `finish_reason == "length"`, which indicates `output_reserve` is too small.

### Budget allocation templates by model window size

Even when a model advertises a `128K` or `200K` window, filling it completely hurts recall and latency. Use these starting templates and tune on your eval set:

| Model `context_limit` | `output_reserve` | `safety_margin` (`~3%`) | `input_budget` | Recommended `retrieval` Cap | Recommended `history` Cap |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`8,192`** | `1,024` | `256` | `6,912` | `2,000` | `2,500` |
| **`32,768`** | `2,048` | `1,024` | `29,696` | `6,000` | `12,000` |
| **`128,000`** | `4,096` | `4,096` | `119,808` | `12,000` | `24,000` |
| **`200,000`** | `8,192` | `6,000` | `185,808` | `16,000` | `32,000` |

Notice that on `128K` and `200K` models, the recommended `retrieval` and `history` caps stay *far below* `input_budget`—because **context rot** degrades accuracy long before you hit the hard API ceiling.

### Concrete worked example: an `8,192`-token window under pressure

Suppose a model has `context_limit = 8,192`, `output_reserve = 1,024`, `safety_margin = 256` (`input_budget = 6,912`), and a per-section cap of `retrieval <= 2,000` tokens. Now `12` candidate blocks arrive totaling `9,530` tokens (an overflow of `2,618` tokens):
- **Priority 0 (Pinned — `1,950` tokens):** `sys_core` (`620`), `tool_schemas` (`1,150`), `current_query` (`180`). Always kept.
- **Priority 1 (High — `2,780` tokens):** `user_prefs` (`240`), `turn_9_recent` (`780`), `turn_8_recent` (`810`), `chunk_top1` (`950`). Running total: `4,730` tokens (`retrieval` at `950 / 2,000`).
- **Priority 2 (Medium — `1,810` tokens):** `chunk_top3` (`890`) fits `retrieval` (`950 + 890 = 1,840 <= 2,000`)! `chunk_top2` (`920`) would push `retrieval` to `2,760 > 2,000`, so the section cap evicts `chunk_top2` even though global headroom remains.
- **Priority 3 (Low — `2,990` tokens):** `chunk_top4` (`840`) is blocked by the retrieval cap; `turn_2_old` (`1,050`) fits in the remaining global budget (`5,620 + 1,050 = 6,670 <= 6,912`); `turn_1_old` (`1,100`) overflows (`6,670 + 1,100 = 7,770 > 6,912`) and is evicted.

Result: `9` items kept (`6,670` tokens, `242` tokens headroom), `3` items dropped (`2,860` tokens), and `1,024` output tokens guaranteed.

### Budgeting policies: comparison matrix

| Policy | Latency Impact | KV-Cache Prefix-Hit Impact | Recall Quality | Token Cost Control | Failure Mode |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **No budget (send until API error)** | Unpredictable spikes | Breaks when API rejects/retries | Degrades in bloated windows | Unbounded | `400 context_length_exceeded` crashes |
| **Naive FIFO message slicing** | Low | Breaks if front items shift | Drops `system` or early constraints | Bounded, but blunt | Silent instruction amnesia |
| **Priority tiers (global cap only)** | Predictable | High (static P0 stays at front) | Good, but one noisy section can dominate | Hard-capped at `input_budget` | Retrieval can crowd out recent history |
| **Priority tiers + section caps** | Predictable & bounded | High (P0 prefix untouched) | Balanced across memory, RAG, and history | Hard-capped globally & per section | Requires tuning cap ratios per workload |

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical):**
> A code-review agent uses a `16,384`-token model with `output_reserve = 2,048` and `safety_margin = 0`, estimating tokens with `len(text) // 4`.
> - **Failure symptom:** `12%` of PR reviews fail with `400 context_length_exceeded`, and another `8%` return truncated JSON missing the `verdict` field.
> - **Root cause:** Minified JSON tool schemas and Python/TypeScript diffs tokenize at `~2.7` chars/token—not `4.0` chars/token.
> - **Token math:** A `57,000`-character payload (`14,250` estimated tokens via `// 4`) actually tokenizes to `57,000 / 2.7 = 21,111` real tokens, exceeding `16,384` by `4,727` tokens! Even on `14,000`-real-token inputs, forgetting `output_reserve` leaves only `2,384` tokens, and `0` safety margin leaves no room for `~6` framing tokens per message across `30` messages (`180` tokens).
> - **Fix:** Switch `TokenEstimator` to content-aware ratios (`json=2.8`, `code=3.2`, `prose=4.0`), add `+6` framing tokens per message, enforce `safety_margin = 512` (`~3%`), and cap `input_budget = 16,384 - 2,048 - 512 = 13,824`. API overflow errors drop to `0%`.

## Build it step by step

Run this pure-Python 3 script to implement `BudgetConfig`, `TokenEstimator`, and `BudgetAllocator` with per-section caps, content-aware token estimation, and edge-case unit tests (`BudgetOverflowError` on pinned overflow, exact boundary fit, and JSON vs. prose density).

```python
from dataclasses import dataclass, field


class BudgetOverflowError(ValueError):
    """Raised when pinned Priority-0 items exceed the available input budget."""


@dataclass(frozen=True)
class SectionItem:
    section: str
    item_id: str
    tokens: int
    priority: int  # 0 = pinned (never drop), 1 = high, 2 = medium, 3 = low


@dataclass(frozen=True)
class BudgetConfig:
    context_limit: int
    output_reserve: int
    safety_margin: int
    section_caps: dict[str, int] = field(default_factory=dict)

    @property
    def input_budget(self) -> int:
        budget = self.context_limit - self.output_reserve - self.safety_margin
        if budget <= 0:
            raise ValueError("input_budget must be positive")
        return budget


@dataclass
class AllocationReport:
    kept: list[SectionItem]
    dropped: list[SectionItem]
    used_tokens: int
    input_budget: int
    section_usage: dict[str, int]

    @property
    def headroom(self) -> int:
        return self.input_budget - self.used_tokens


class TokenEstimator:
    """Content-aware token estimator accounting for prose vs. JSON/code density."""

    CHARS_PER_TOKEN = {"prose": 4.0, "code": 3.2, "json": 2.8}

    @classmethod
    def estimate_text(cls, text: str, content_type: str = "prose") -> int:
        if not text:
            return 0
        ratio = cls.CHARS_PER_TOKEN.get(content_type, 3.6)
        return max(1, int(len(text) / ratio + 0.999))

    @classmethod
    def estimate_message(cls, text: str, content_type: str = "prose", framing: int = 6) -> int:
        return cls.estimate_text(text, content_type) + framing


class BudgetAllocator:
    """Deterministic priority- and section-cap-aware context budget packer."""

    def __init__(self, config: BudgetConfig):
        self.config = config

    def allocate(self, items: list[SectionItem]) -> AllocationReport:
        budget = self.config.input_budget
        pinned = [x for x in items if x.priority == 0]
        flexible = [x for x in items if x.priority > 0]

        section_usage: dict[str, int] = {}
        used = 0
        for p in pinned:
            used += p.tokens
            section_usage[p.section] = section_usage.get(p.section, 0) + p.tokens

        if used > budget:
            raise BudgetOverflowError(
                f"Pinned items ({used} tokens) exceed input_budget ({budget} tokens)"
            )

        kept = list(pinned)
        dropped: list[SectionItem] = []

        # Deterministic sort: priority asc, then smaller tokens first, then item_id
        for item in sorted(flexible, key=lambda x: (x.priority, x.tokens, x.item_id)):
            sec_used = section_usage.get(item.section, 0)
            sec_cap = self.config.section_caps.get(item.section)
            if sec_cap is not None and sec_used + item.tokens > sec_cap:
                dropped.append(item)
                continue
            if used + item.tokens <= budget:
                kept.append(item)
                used += item.tokens
                section_usage[item.section] = sec_used + item.tokens
            else:
                dropped.append(item)

        return AllocationReport(kept, dropped, used, budget, section_usage)


def main() -> None:
    cfg = BudgetConfig(
        context_limit=8192,
        output_reserve=1024,
        safety_margin=256,
        section_caps={"retrieval": 2000},
    )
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

    report = BudgetAllocator(cfg).allocate(candidates)
    total_req = sum(x.tokens for x in candidates)
    print(f"Input budget: {report.input_budget} | Requested: {total_req} (overflow: {total_req - report.input_budget})")
    print(f"Kept ({len(report.kept)} items, {report.used_tokens} tok): {[x.item_id for x in report.kept]}")
    print(f"Dropped ({len(report.dropped)} items, {sum(x.tokens for x in report.dropped)} tok): {[x.item_id for x in report.dropped]}")
    print(f"Section usage: {report.section_usage} | Headroom: {report.headroom}")

    # Content-aware estimation comparison
    sample = '{"status": "error", "code": 502, "upstream": "auth-svc"}'
    print(
        f"Token estimate for {len(sample)}-char JSON: "
        f"prose={TokenEstimator.estimate_text(sample, 'prose')}, "
        f"json={TokenEstimator.estimate_text(sample, 'json')}"
    )

    # Unit tests for edge cases
    assert TokenEstimator.estimate_text("", "prose") == 0
    assert TokenEstimator.estimate_text(sample, "json") > TokenEstimator.estimate_text(sample, "prose")
    assert report.section_usage["retrieval"] <= 2000

    # Pinned overflow must fail fast
    try:
        BudgetAllocator(BudgetConfig(1000, 300, 100)).allocate([SectionItem("system", "huge", 700, 0)])
        assert False, "Expected BudgetOverflowError"
    except BudgetOverflowError:
        pass

    # Exact fit boundary test
    exact = BudgetAllocator(BudgetConfig(1000, 200, 50)).allocate([SectionItem("system", "s", 750, 0)])
    assert exact.headroom == 0 and exact.used_tokens == 750
    print("All assertions passed.")


if __name__ == "__main__":
    main()
```

**Observed output:**

```text
Input budget: 6912 | Requested: 9530 (overflow: 2618)
Kept (9 items, 6670 tok): ['sys_core', 'tool_schemas', 'current_query', 'user_prefs', 'turn_9_recent', 'turn_8_recent', 'chunk_top1', 'chunk_top3', 'turn_2_old']
Dropped (3 items, 2860 tok): ['chunk_top2', 'chunk_top4', 'turn_1_old']
Section usage: {'system': 620, 'tools': 1150, 'user': 180, 'memory': 240, 'history': 2640, 'retrieval': 1840} | Headroom: 242
Token estimate for 56-char JSON: prose=14, json=20
All assertions passed.
```

### Extending this prototype to production

- **Walkthrough of `BudgetAllocator`**:
  - `BudgetConfig.input_budget` enforces the hard invariant `context_limit - output_reserve - safety_margin` and fails if non-positive.
  - `allocate()` separates `priority == 0` items first; if their sum exceeds `input_budget`, it raises `BudgetOverflowError` rather than silently truncating system rules or the user query.
  - Flexible items (`priority > 0`) are packed in `(priority, tokens, item_id)` order while respecting per-section `section_caps` (e.g., `retrieval <= 2000`), returning an `AllocationReport` with `kept`, `dropped`, `section_usage`, and `headroom`.
- **Calibrate `TokenEstimator` against your target model**: Run your real payloads (system prompt, JSON tool outputs, code diffs) through `tiktoken` or your provider's token-counting endpoint and adjust `CHARS_PER_TOKEN` if your domain skews dense (e.g., minified stack traces or non-Latin scripts).
- **Preserve chronological order after eviction**: `BudgetAllocator` selects *which* items survive; before serializing to the LLM API, re-sort `kept` items back into their canonical context order (`system -> tools -> memory -> retrieval -> history -> user`) so KV-cache alignment and conversational flow stay intact.
- **Track `headroom` and `dropped` telemetry**: Emit `len(report.dropped)` and `report.headroom` as structured metrics—a rising eviction rate is an early warning that your agent needs compaction (Lesson 03) or tool offloading (Lesson 05).

## Common mistakes and debugging

1. **Forgetting `output_reserve` in the budget**:
   - *Symptom:* Model responses end mid-sentence or mid-JSON (`{"action": "resta`) with `finish_reason="length"`.
   - *Root cause:* Allowing `8,100` input tokens inside an `8,192`-token window leaves only `92` tokens for generation.
   - *Fix:* Always subtract `output_reserve` (e.g., `1,024–4,096` tokens depending on expected answer length) before allocating input.

2. **Using `len(text) // 4` on dense JSON, stack traces, or CJK text**:
   - *Symptom:* Local token counter says `6,500` tokens, but the provider API rejects with `8,400 > 8,192`.
   - *Root cause:* Punctuation, brackets, UUIDs, and non-ASCII characters split into far more tokens (`2.5–3.2` chars/token, or `~1.5` chars/token for CJK) than English prose.
   - *Fix:* Use the model's exact tokenizer (`tiktoken` or provider `count_tokens` API) or content-aware ratios plus a `3–5%` `safety_margin`.

3. **Counting only message `content` strings**:
   - *Symptom:* Long multi-turn chats with many short messages overflow earlier than predicted.
   - *Root cause:* Every chat message adds `~4–10` framing tokens (`role`, delimiters), and tool calls add JSON wrapper overhead.
   - *Fix:* Add per-message framing tokens (`estimate_message(..., framing=6)`) to every turn.

4. **Silently truncating Priority 0 items when `used > input_budget`**:
   - *Symptom:* An agent suddenly ignores safety rules or forgets what tools exist after a new tool is added.
   - *Root cause:* A generic slicer trimmed the front or back of the prompt when `system + tools` grew past the budget.
   - *Fix:* Raise `BudgetOverflowError` on Priority 0 overflow so misconfigured prompts fail fast in CI or staging.

5. **Sorting flexible items solely by `tokens` without `priority`**:
   - *Symptom:* Trivial 20-token chitchat turns survive while an 800-token high-relevance retrieved runbook is evicted.
   - *Root cause:* Packing by smallest-first maximizes item count rather than task utility.
   - *Fix:* Always sort primarily by `priority` ascending (`1` before `2` before `3`), using `tokens` only as a tie-breaker within the same priority tier.

## Interview practice

1. **How do you compute the safe `input_budget` for a model with a `128,000`-token window if you expect up to `4,096` output tokens?**
   <details>
   <summary>Model Answer</summary>

   Subtract both `output_reserve` (`4,096`) and a `safety_margin` (e.g., `2,048–4,096` tokens for framing/tokenizer drift) from `128,000`, giving an `input_budget` around `120,000–121,856` tokens. Never budget `100%` of the window for input.
   </details>

2. **Why is priority-tiered eviction better than naive FIFO truncation of the message list?**
   <details>
   <summary>Model Answer</summary>

   Naive FIFO truncation can accidentally drop the system prompt, tool schemas, or pinned user constraints if they sit at the front of the list, or drop high-value retrieved evidence while keeping noisy middle turns. Priority-tiered eviction guarantees Priority 0 invariants are never dropped and cuts low-utility items first.
   </details>

3. **Why do you need per-section caps in addition to a global `input_budget`?**
   <details>
   <summary>Model Answer</summary>

   Without per-section caps, a single spiky section—like a verbose RAG step or a huge tool output—can consume the entire flexible budget and starve conversation history or long-term memory. Section caps enforce balanced representation across context blocks.
   </details>

4. **What happens if you sort by `(priority, tokens)` and `chunk_top3` (`890` tok) fits while `chunk_top2` (`920` tok) does not?**
   <details>
   <summary>Model Answer</summary>

   In a greedy packer, `chunk_top3` is packed first if smaller tokens break ties, or if `chunk_top2` hits a section cap. If rank order matters more than packing density within a priority tier, sort by `(priority, rank_index)` instead of `(priority, tokens)` so higher-ranked chunks are always preferred.
   </details>

5. **How do `output_reserve` and `max_tokens` (the API parameter) relate?**
   <details>
   <summary>Model Answer</summary>

   `output_reserve` in your context budget should equal or exceed the `max_tokens` (or `max_completion_tokens`) parameter you pass to the LLM API. That guarantees `actual_input_tokens + max_tokens <= context_limit`, preventing both API validation errors and mid-response truncation.
   </details>

6. **When is a `~4 chars/token` heuristic dangerous, and how do you mitigate it without slowing down the hot path?**
   <details>
   <summary>Model Answer</summary>

   It is dangerous on minified JSON, code, stack traces, and non-English scripts where density can reach `1.5–2.8` chars/token. Mitigate it by using content-type-specific ratios (`json=2.8`, `code=3.2`), adding per-message framing overhead, keeping a `3–5%` `safety_margin`, and running an exact local tokenizer (like `tiktoken`) when available.
   </details>

7. **How should `output_reserve` be sized when using a reasoning model with internal chain-of-thought tokens?**
   <details>
   <summary>Model Answer</summary>

   Reasoning models deduct both hidden thinking tokens and visible output tokens from `max_completion_tokens` / `output_reserve`. If a task needs `500` tokens of visible JSON and `3,000` tokens of reasoning, `output_reserve` must be at least `3,500–4,096` tokens so the model does not exhaust its generation budget mid-thought.
   </details>

### Production checklist for token accounting

Before deploying a budgeted context pipeline:
- Verify `output_reserve >= max_tokens` on every model profile so generation never truncates early.
- Unit-test `BudgetOverflowError` by confirming Priority-0 items (`system + tools + query`) fit comfortably within `35%` of `input_budget` on small windows.
- Log both `estimated_tokens` and provider-reported `prompt_tokens` to detect tokenizer drift across new languages or payloads.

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

Token accounting turns context assembly from guesswork into a deterministic budget problem. By reserving `output_reserve` and `safety_margin` up front, enforcing per-section caps, and evicting lower-priority items before making the API call, you prevent silent truncation, output starvation, and `context_length_exceeded` failures.

---

Previous: [What Goes into a Context, and Why Order Matters](../00-what-goes-into-a-context-and-why-order-matters/README.md) · Next: [Selecting and Ranking What to Include](../02-selecting-and-ranking-what-to-include/README.md) · Track overview: [Track: Context Engineering](../README.md)
