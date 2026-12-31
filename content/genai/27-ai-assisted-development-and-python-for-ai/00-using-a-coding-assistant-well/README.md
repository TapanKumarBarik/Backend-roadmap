# Using a Coding Assistant Well

**Track 27: AI-Assisted Development and Python for AI · Lesson 1 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (Python 3.10+)

> [!sixty]
> 1. **Context quality beats prompt length.** A coding assistant needs the exact function signature, data shapes, invariants, and failing test—not an entire repository dump.
> 2. **Work in small, verifiable diffs.** Ask for one function or one endpoint at a time and run a check (`pytest`, `mypy`, or a script) before moving on.
> 3. **Assistants hallucinate plausible APIs.** They invent non-existent keyword arguments, outdated library methods, and silent fallbacks when uncertain.
> 4. **Pin constraints explicitly.** State the Python version, dependencies allowed, error-handling policy, and non-goals up front.
> 5. **You own the architecture.** Use the assistant to draft boilerplate and explore edge cases, never to decide system boundaries without review.

> [!key]
> Treat a coding assistant like a fast, literal pair programmer with no persistent memory of your production invariants: give it a bounded context bundle, demand small diffs, and verify every step with runnable checks.

<!-- play: genai-valid-levels -->

## Why this matters

Coding assistants accelerate boilerplate, tests, and refactors, but unguided prompts ("build me an AI service") produce sprawling diffs full of mismatched library versions, swallowed exceptions, and hidden assumptions. Teams that get consistent value from assistants treat prompting as context engineering: they feed the assistant only the contract and constraints it needs, ask for one small step at a time, and run automated checks after every edit.

In this lesson, you will cover:
- Giving it the right context
- Small steps and checks
- Where assistants go wrong

## How it works

```mermaid
flowchart LR
    A["1. Define Contract & Constraints"] --> B["2. Pack Bounded Context Bundle"]
    B --> C["3. Request One Small Diff"]
    C --> D["4. Run Tests & Type Checks"]
    D -->|Fail| E["5. Feed Exact Error Back"]
    E --> C
    D -->|Pass| F["6. Review & Commit Step"]
```

### Worked example: chunking text with overlap

Suppose you ask an assistant: *"Write a Python function to split text into overlapping chunks."* Without constraints, it often writes `range(0, len(text), size - overlap)` and forgets what happens when `overlap >= size` (an infinite loop or `ValueError` from `range` step `<= 0`) or when `text == ""`.

Instead, you pack a **context bundle** with four parts:
1. **Task:** Split text into overlapping chunks without infinite loops.
2. **Signature:** `def chunk_text(text: str, size: int, overlap: int) -> list[str]:`
3. **Invariants:** Raise `ValueError` if `size <= 0` or `overlap < 0` or `overlap >= size`; return `[]` for empty text; stop once the end of `text` is reached.
4. **Failing test:** `assert chunk_text("abcdef", 4, 2) == ["abcd", "cdef"]`.

When you run the test immediately after generating that single function, you catch off-by-one trailing slices (like an unwanted `["ef"]` at the end) before building a whole RAG pipeline on top of it.

## Build it step by step

Save this script as `demo_00.py` and run it with Python 3.10+. It models a bounded `ContextBundle` with a character budget and verifies the generated `chunk_text` implementation against edge cases.

```python
"""Lesson 00 demo: context budgeting and step-by-step verification."""
from dataclasses import dataclass


@dataclass(frozen=True)
class ContextBundle:
    task: str
    signature: str
    invariants: tuple[str, ...]
    failing_test: str

    def render(self, max_chars: int = 450) -> str:
        parts = [
            f"TASK: {self.task}",
            f"SIGNATURE: {self.signature}",
            "INVARIANTS:\n" + "\n".join(f"- {inv}" for inv in self.invariants),
            f"FAILING TEST:\n{self.failing_test}",
        ]
        prompt = "\n\n".join(parts)
        if len(prompt) > max_chars:
            raise ValueError(f"Context bundle too large: {len(prompt)} > {max_chars} chars")
        return prompt


def chunk_text(text: str, size: int, overlap: int) -> list[str]:
    if size <= 0:
        raise ValueError("size must be positive")
    if overlap < 0 or overlap >= size:
        raise ValueError("overlap must satisfy 0 <= overlap < size")
    if not text:
        return []
    step = size - overlap
    chunks: list[str] = []
    for start in range(0, len(text), step):
        chunk = text[start : start + size]
        chunks.append(chunk)
        if start + size >= len(text):
            break
    return chunks


def main() -> None:
    bundle = ContextBundle(
        task="Split text into overlapping chunks without infinite loops.",
        signature="def chunk_text(text: str, size: int, overlap: int) -> list[str]:",
        invariants=(
            "Raise ValueError if size <= 0 or overlap >= size or overlap < 0.",
            "Return [] for empty text.",
            "Stop once the end of text is reached.",
        ),
        failing_test="assert chunk_text('abcdef', 4, 2) == ['abcd', 'cdef']",
    )
    rendered = bundle.render()
    print(f"Context chars: {len(rendered)}")
    print("Test empty:", chunk_text("", 4, 2))
    print("Test overlap:", chunk_text("abcdef", 4, 2))
    try:
        chunk_text("abcdef", 4, 4)
    except ValueError as exc:
        print("Caught invalid overlap:", exc)


if __name__ == "__main__":
    main()
```

Observed output:

```text
Context chars: 358
Test empty: []
Test overlap: ['abcd', 'cdef']
Caught invalid overlap: overlap must satisfy 0 <= overlap < size
```

## Common mistakes and debugging

- **Dumping 10 unrelated files into the prompt:** Extra files dilute attention and cause the assistant to mimic unrelated patterns. Trim context to the target module, its types, and one reference example.
- **Accepting multi-file rewrites in one shot:** Large diffs hide subtle regressions. Revert, break the task into 20–40 line steps, and verify each step.
- **Fixing symptoms with "try again":** Pasting *"it failed"* without the traceback makes the assistant guess. Always paste the exact assertion failure or stack trace.
- **Hallucinated flags or deprecated APIs:** Assistants trained on older code often emit Pydantic v1 `.dict()` instead of v2 `.model_dump()`, or invented `httpx` options. Pin the library version in your prompt and verify imports.

## Interview practice

1. **Question:** How do you decide what context to give a coding assistant for a bug fix?
   - **Answer:** Include the failing test or exact traceback, the function under test, its input/output types, and any non-obvious invariants (such as idempotency or timeout limits). Omit unrelated modules.
2. **Question:** Why do small, tested steps outperform one-shot feature generation?
   - **Answer:** Errors compound across steps. Checking each small diff immediately isolates whether a failure came from a misunderstood requirement, a wrong API, or an edge case.
3. **Question:** Name three common failure modes of AI-generated Python code.
   - **Answer:** Invented or deprecated library APIs, overly broad `except Exception` blocks that hide failures, and missing boundary checks (empty inputs, `None`, or resource limits).

> [!cheatsheet]
> - **Context formula:** Task + Signature + Invariants + Failing Test.
> - **Step size:** One function or one endpoint per prompt; run checks after every edit.
> - **Constraint checklist:** Python version, allowed packages, error policy, performance/timeout bounds.
> - **Debug loop:** Run -> Read exact traceback -> Paste minimal failing slice -> Re-run.

## Quiz

<details>
<summary>1. What four items belong in a minimal context bundle for a new helper function?</summary>

The task goal, the exact function signature (with types), the invariants/edge cases, and a concrete test case.
</details>

<details>
<summary>2. Why should you avoid pasting an entire repository into a single prompt?</summary>

Irrelevant code adds noise, increases token cost, and can cause the assistant to copy patterns from unrelated modules instead of following your current contract.
</details>

<details>
<summary>3. What happens in `range(0, len(text), size - overlap)` if `overlap == size` and you omit validation?</summary>

`step` becomes `0`, which raises `ValueError: range() arg 3 must not be zero`—or worse, in a `while` loop it causes an infinite loop.
</details>

<details>
<summary>4. When an assistant's code fails a test, what is the most effective follow-up?</summary>

Paste the exact test assertion or traceback and state which invariant was violated, rather than asking it to "fix it" without evidence.
</details>

<details>
<summary>5. Why should you pin library versions (e.g., Pydantic v2, FastAPI 0.115+) in prompts?</summary>

Assistants mix v1 and v2 idioms from training data unless told which major version and API style your project targets.
</details>

<details>
<summary>6. True or False: Asking an assistant to generate both the implementation and the tests at the same time guarantees the requirements are met.</summary>

False. If the assistant misunderstands a requirement, it will write tests that match its buggy implementation. Write or review the test cases first.
</details>

Practice the full 16-question set: [Quiz: Using a Coding Assistant Well](/practice/quiz/genai-27-00-using-a-coding-assistant-well/)

## References

- [Python `dataclasses` documentation](https://docs.python.org/3/library/dataclasses.html)
- [Python `typing` documentation](https://docs.python.org/3/library/typing.html)
- [pytest documentation](https://docs.pytest.org/en/stable/)

## Summary

Using a coding assistant well is an engineering discipline: bound the context to signatures, invariants, and tests; work in small diffs; and verify every step with runnable checks before moving forward.

---

Next: [Reviewing and Testing AI-Written Code](../01-reviewing-and-testing-ai-written-code/README.md) · Track overview: [Track: AI-Assisted Development and Python for AI](../README.md)
