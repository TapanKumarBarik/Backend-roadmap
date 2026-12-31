# Tool Results and Long Outputs

**Track 24: Context Engineering · Lesson 6 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **Raw tool outputs are the #1 cause of sudden context blowup.** A single `query_logs`, `SELECT *`, or `cat` call can return `3,000–20,000` tokens and get re-sent on every subsequent step of the agent loop.
> 2. **Trim and filter before the observation enters history.** Extract error lines, schema headers, or summary stats in host code rather than pasting raw payloads into the message list.
> 3. **Use pointers instead of payloads.** Save the full output to an external store (`artifact://query_logs/005`) and inject a compact `~100`-token preview + pointer so the agent can drill down only if needed.
> 4. **Keep the model on task over many steps.** Small, clean observations prevent attention dilution and keep quadratic multi-step token costs flat.

> [!key]
> **Never let an unthrottled tool payload enter the message history: store the full artifact externally and inject a bounded preview with an `artifact://` pointer.**

<!-- play: genai-context-cut -->

## Why this matters

In a multi-step agent loop, every observation added at step `t` is re-sent in the prompt at steps `t+1, t+2, ..., k`. If `query_logs` returns `250` lines (`~3,361` tokens) of mostly `INFO status=200` noise on each of 5 steps, your cumulative billed input tokens explode to `56,415` tokens—and the 3 `ERROR`/`FATAL` lines that actually matter are buried inside 1,200 lines of `200 OK` clutter.

This lesson covers:
- **Trimming tool output before it enters the context**: enforcing an `inline_token_cap` in the host runtime.
- **Pointers instead of payloads**: offloading full outputs to an artifact store and returning a structured preview (`Head`, `Key matches`, `Tail`, `artifact://...`).
- **Keeping the model on task over many steps**: why bounded observations preserve both budget and reasoning focus.

## How it works

### Host-side tool output offloading

```mermaid
flowchart TD
    T["Tool executes in host\n(e.g. 250 log lines, 3,361 tokens)"] --> C{"tokens <= inline_token_cap\n(120)?"}
    C -- "Yes" --> Inline["Return raw output to context"]
    C -- "No" --> Store["Save full output to artifact store\n(artifact://query_logs/005)"]
    Store --> Preview["Build compact preview (~99 tokens):\nHead + ERROR/FATAL matches + Tail + pointer"]
    Preview --> Ctx["Append preview to message history"]
```

### Concrete worked example: 5-step log debugging run

Compare a 5-step agent run (`base_prompt = 1,200` tokens) where each step calls `query_logs` returning a `250`-line log (`3,361` tokens):
- **Raw inline (`inline_token_cap = None`)**:
  - Step 1 prompt: `1,200 + 3,361 = 4,561` tokens
  - Step 5 prompt: `1,200 + 5 * 3,361 = 18,005` tokens
  - **5-step cumulative input:** `56,415` tokens
- **Pointer offloading (`inline_token_cap = 120`)**:
  - Each `3,361`-token log is saved to `artifact://query_logs/001..005` and replaced by a `99`-token preview containing the first line, the 3 `ERROR`/`FATAL` lines, and the last line.
  - Step 5 prompt: `1,200 + 5 * 99 = 1,695` tokens
  - **5-step cumulative input:** `7,485` tokens (**`86.7%` reduction!**)

All three diagnostic lines (`TLS handshake failed`, `502 Bad Gateway`, `FATAL healthcheck failed`) remain visible in the context, while the `247` `INFO` lines stay in external storage.

## Build it step by step

Run this pure-Python 3 script to build `ToolOutputProcessor` and compare the 5-step cumulative token cost with and without pointer offloading.

```python
from dataclasses import dataclass


@dataclass
class ToolArtifact:
    artifact_id: str
    full_text: str
    tokens: int


class ToolOutputProcessor:
    def __init__(self, inline_token_cap: int = 120):
        self.inline_token_cap = inline_token_cap
        self.store: dict[str, ToolArtifact] = {}
        self._counter = 0

    def process(self, tool_name: str, raw_output: str) -> tuple[str, int]:
        raw_tokens = max(1, len(raw_output) // 4)
        if raw_tokens <= self.inline_token_cap:
            return raw_output, raw_tokens

        self._counter += 1
        art_id = f"artifact://{tool_name}/{self._counter:03d}"
        self.store[art_id] = ToolArtifact(art_id, raw_output, raw_tokens)

        lines = raw_output.splitlines()
        errors = [ln for ln in lines if "ERROR" in ln or "FATAL" in ln][:3]
        preview = (
            f"[OFFLOADED {art_id} | {len(lines)} lines, ~{raw_tokens} tokens]\n"
            f"Head: {lines[0][:70] if lines else ''}\n"
            f"Key matches ({len(errors)}): " + " | ".join(e[:60] for e in errors) + "\n"
            f"Tail: {lines[-1][:70] if lines else ''}"
        )
        preview_tokens = max(1, len(preview) // 4)
        return preview, preview_tokens


# Simulate a 5-step agent run where each tool call returns a 250-line log (~3,000 tokens)
sample_log_lines = [f"2026-12-30T10:00:{i:02d}Z INFO request_id={1000+i} status=200" for i in range(247)]
sample_log_lines.insert(120, "2026-12-30T10:02:00Z ERROR auth-svc: TLS handshake failed (cert expired)")
sample_log_lines.insert(180, "2026-12-30T10:03:00Z ERROR gateway: 502 Bad Gateway upstream=auth-svc")
sample_log_lines.append("2026-12-30T10:04:10Z FATAL healthcheck failed 3 consecutive times")
raw_log = "\n".join(sample_log_lines)

proc = ToolOutputProcessor(inline_token_cap=120)
base_prompt_tokens = 1200
raw_step_total = 0
trimmed_step_total = 0

raw_history_tok = 0
trimmed_history_tok = 0
for step in range(1, 6):
    raw_tok = max(1, len(raw_log) // 4)
    preview, trim_tok = proc.process("query_logs", raw_log)
    raw_history_tok += raw_tok
    trimmed_history_tok += trim_tok
    raw_step_total += base_prompt_tokens + raw_history_tok
    trimmed_step_total += base_prompt_tokens + trimmed_history_tok

print(f"Single tool output: raw={len(raw_log)//4} tokens -> pointer preview={trim_tok} tokens")
print(f"5-step cumulative input tokens (raw):     {raw_step_total:,}")
print(f"5-step cumulative input tokens (trimmed): {trimmed_step_total:,}")
print(f"Token reduction: {(1 - trimmed_step_total / raw_step_total):.1%}")
print("\nSample pointer injected into context:")
print(preview)
```

**Observed output:**

```text
Single tool output: raw=3361 tokens -> pointer preview=99 tokens
5-step cumulative input tokens (raw):     56,415
5-step cumulative input tokens (trimmed): 7,485
Token reduction: 86.7%

Sample pointer injected into context:
[OFFLOADED artifact://query_logs/005 | 250 lines, ~3361 tokens]
Head: 2026-12-30T10:00:00Z INFO request_id=1000 status=200
Key matches (3): 2026-12-30T10:02:00Z ERROR auth-svc: TLS handshake failed (c | 2026-12-30T10:03:00Z ERROR gateway: 502 Bad Gateway upstream | 2026-12-30T10:04:10Z FATAL healthcheck failed 3 consecutive 
Tail: 2026-12-30T10:04:10Z FATAL healthcheck failed 3 consecutive times
```

## Common mistakes and debugging

- **Blindly slicing `raw_output[:1000]`**: A naive head slice throws away stack traces and `FATAL` errors that usually appear at the *bottom* of logs or test runners. Always keep head + tail + error-pattern matches (or structured summaries).
- **Offloading without providing a read-back tool**: If you give the model `artifact://query_logs/005` but no `read_artifact(id, offset, limit)` tool, the model cannot inspect omitted lines when it genuinely needs them.
- **Letting raw tool errors loop forever**: If a tool returns a 500-line stack trace and the model retries the same call 4 times, you pay `4x` unless you offload and cap repeats.

## Interview practice

1. **Why is offloading a 3,000-token tool output to an `artifact://` pointer much more impactful in an agent loop than in a single-turn call?**
   <details>
   <summary>Model Answer</summary>

   In a stateless agent loop, every message in history is re-sent on all subsequent steps. A `3,000`-token payload at step 1 of a 10-step run costs `10 * 3,000 = 30,000` input tokens, not `3,000`, and dilutes attention on every turn.
   </details>

2. **What should a good offloaded tool preview contain?**
   <details>
   <summary>Model Answer</summary>

   The `artifact://` ID and total size/line count, the head (schema/header), key signal lines (e.g., `ERROR`/`FATAL` matches or row counts), and the tail (final status/exit summary), paired with a `read_artifact` tool for targeted drill-down.
   </details>

> [!cheatsheet] Tool Results & Long Outputs — Quick Reference
> - **Hard cap:** Enforce `inline_token_cap` in the host tool runner, not via prompt instructions.
> - **Pointer format:** `[OFFLOADED artifact://tool/id | N lines, ~M tokens]` + Head + Key matches + Tail.
> - **Drill-down:** Pair offloading with a `read_artifact(id, line_start, line_end)` or `grep_artifact(id, pattern)` tool.

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Tool Results & Long Outputs Quiz](/practice/quiz/genai-24-05-tool-results-and-long-outputs/).

<details>
<summary><strong>1. Why does naive `raw_output[:500]` truncation often hide the root cause of a failed command?</strong></summary>

Build logs, test suites, and stack traces usually print the actual error and exit summary at the tail, not the first 500 characters.
</details>

<details>
<summary><strong>2. In the 5-step simulation, by what percentage did pointer offloading reduce cumulative input tokens?</strong></summary>

`86.7%` (from `56,415` down to `7,485` tokens).
</details>

<details>
<summary><strong>3. Where should `inline_token_cap` be enforced?</strong></summary>

In the host program's tool-execution wrapper before appending the observation to the message list.
</details>

<details>
<summary><strong>4. What companion tool makes pointer offloading lossless when the model needs more detail?</strong></summary>

A targeted reader tool such as `read_artifact(artifact_id, start_line, end_line)` or `grep_artifact(artifact_id, pattern)`.
</details>

<details>
<summary><strong>5. True or False: Offloading a 3,361-token log to a 99-token preview saved 3,262 tokens only once on Step 1.</strong></summary>

False. Because the history is re-sent on every subsequent step, it saved `3,262` tokens on Step 1, Step 2, Step 3, Step 4, and Step 5.
</details>

<details>
<summary><strong>6. Besides token cost, how does trimming noisy `INFO` lines help the model?</strong></summary>

It raises the signal-to-noise ratio in the context window, keeping attention focused on the `ERROR`/`FATAL` lines and the active goal.
</details>

## References

- [Anthropic Engineering: Effective context engineering for AI agents](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- [OpenAI Docs: Function calling best practices](https://platform.openai.com/docs/guides/function-calling)

## Summary

Unbounded tool outputs multiply across every turn of an agent loop. Enforcing an `inline_token_cap` in the host runtime—storing full payloads externally and injecting a compact `Head + Key matches + Tail + artifact://` preview—slashes token cost while keeping the model focused on task-critical signals.

---

Previous: [Memory: Short-Term, Long-Term and Retrieved](../04-memory-short-term-long-term-and-retrieved/README.md) · Next: [Testing Context Changes](../06-testing-context-changes/README.md) · Track overview: [Track: Context Engineering](../README.md)
