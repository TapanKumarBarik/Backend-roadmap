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

The difference between a 5-minute win and a 2-hour debugging spiral usually comes down to **what was in the context window** and **how large the requested diff was**. When you paste 12 unrelated files into a chat, you dilute the assistant's attention and invite it to copy obsolete patterns from legacy modules. When you ask for 300 lines across four files in one shot, subtle bugs—like off-by-one chunk boundaries, unvalidated inputs, or deprecated library calls—hide inside plausible-looking code.

In this lesson, you will cover:
- Giving it the right context (bounded context bundles and constraint pinning)
- Small steps and checks (the AI-assisted TDD and verification loop)
- Where assistants go wrong (hallucinated APIs, silent fallbacks, and context rot)

## How it works

Effective AI-assisted development follows two nested loops: an **outer architectural loop** where you own the boundaries, contracts, and test plan, and an **inner verification loop** where the assistant drafts one small diff at a time against a runnable check.

```mermaid
flowchart LR
    A["1. Define Contract & Constraints"] --> B["2. Pack Bounded Context Bundle"]
    B --> C["3. Request One Small Diff"]
    C --> D["4. Run Tests & Type Checks"]
    D -->|Fail| E["5. Feed Exact Error Back"]
    E --> C
    D -->|Pass| F["6. Review & Commit Step"]
```

Notice what happens when step 4 fails: you do not say *"it broke, fix it."* You feed back the exact traceback, failing assertion, or type-checker diagnostic so the next diff targets the root cause rather than guessing.

### The Context Bundle and Constraint Pinning

A **bounded context bundle** has four mandatory ingredients and one optional one:
1. **Task:** One concrete sentence describing what the function or module must do.
2. **Signature:** Exact Python types (`def chunk_text(text: str, size: int, overlap: int) -> list[str]:`), including return types and union types (`str | None`).
3. **Invariants:** Explicit rules for invalid inputs, boundary conditions, error types (`ValueError` vs returning `[]`), and resource limits.
4. **Failing test:** At least one concrete input/output assertion that currently fails.
5. **Reference snippet (optional):** One 10–20 line example from the same repo showing your preferred logging, error, or Pydantic style.

In addition, pin your **runtime constraints** in a single header line:
- Python version (e.g., `Python 3.12`, `str | None` union syntax)
- Allowed dependencies (e.g., `stdlib only`, or `Pydantic v2.9 + httpx 0.27`)
- Error policy (e.g., `raise ValueError on bad input; never swallow exceptions`)

### The Small-Diff Verification Gate

Even with a great context bundle, multi-file generation compounds errors. Instead, structure work as a sequence of **small, independently verifiable steps** (typically 15–40 changed lines per prompt):

```mermaid
flowchart TD
    S0["Plan: 3-Step Feature"] --> S1["Step 1: Data Model + Validation Tests"]
    S1 --> G1{"Gate: pytest + mypy?"}
    G1 -->|Fail| S1
    G1 -->|Pass| S2["Step 2: Core Pure Function + Edge Tests"]
    S2 --> G2{"Gate: pytest + mypy?"}
    G2 -->|Fail| S2
    G2 -->|Pass| S3["Step 3: HTTP Route / Adapter + Integration Test"]
    G3{"Gate: Full Suite?"}
    S3 --> G3
    G3 -->|Fail| S3
    G3 -->|Pass| Done["Ready for Human Diff Review"]
```

If Step 2 introduces a regression, `git diff` is 25 lines long and takes 30 seconds to diagnose. If you generated Steps 1, 2, and 3 together, you have 200+ lines of interacting assumptions to untangle.

### Structured Comparison: Prompting Strategies for Backend AI Work

| Strategy | Context Supplied | Diff Size | Defect Rate & Debug Cost | Best Used For |
| :--- | :--- | :--- | :--- | :--- |
| **Vague One-Shot Prompt** ("Build a RAG chunker and API") | Minimal or full-repo dump | 200–500+ lines across files | High defect rate; mixes API versions and hides edge-case bugs | Never for production code; throwaway prototypes only |
| **Full-Repo Dump + Refactor** | 10+ files, thousands of tokens | 100+ lines | Medium-high; assistant mimics stale patterns from unrelated files | Only for read-only architecture Q&A, not code generation |
| **Bounded Context Bundle + Small Diff** | Task, signature, invariants, failing test, pinned versions | 15–40 lines (1 function/endpoint) | Low defect rate; failures caught immediately by local checks | Production features, bug fixes, data models, and tests |
| **Error-Driven Repair Loop** | Exact traceback + failing assertion + 1 target function | 5–20 lines | Very low; targets a single proven failure | Fixing failing tests, type errors, and edge-case bugs |

### Constructed Engineering Scenario: The Infinite-Loop Chunker

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical):** Suppose a backend engineer is building an ingestion worker for a document search service and asks a coding assistant: *"Write a Python function to split text into overlapping chunks and wire it into the batch worker."*
>
> **What went wrong:** The assistant generated a 140-line module using `while start < len(text): chunks.append(text[start:start+size]); start += size - overlap`, plus an async worker loop. Everything passed on the happy-path test (`size=500, overlap=50`). In staging, a tenant config accidentally set `overlap=500` (`overlap == size`). `start += 0` turned the `while` loop into an infinite loop, appending identical 500-character slices until the container hit its **4 GiB memory limit** and was `OOMKilled` after 18 seconds, taking down 12 other tenant jobs on the same worker.
>
> **Root cause:** Two process failures compounded: (1) the prompt omitted invariants for `overlap >= size` and `size <= 0`, and (2) the engineer accepted a 140-line multi-component diff without running a boundary test on `chunk_text` in isolation.
>
> **Fix:** Replace the unguarded `while` loop with explicit validation (`if size <= 0` or `overlap < 0 or overlap >= size: raise ValueError(...)`), use a bounded `range(0, len(text), step)` loop with a trailing-slice break, and require a unit test for `overlap == size` and `text == ""` before wiring `chunk_text` into the worker.

### Worked example: chunking text with overlap

Suppose you ask an assistant: *"Write a Python function to split text into overlapping chunks."* Without constraints, it often writes `range(0, len(text), size - overlap)` and forgets what happens when `overlap >= size` (an infinite loop or `ValueError` from `range` step `<= 0`) or when `text == ""`.

Instead, you pack a **context bundle** with four parts:
1. **Task:** Split text into overlapping chunks without infinite loops.
2. **Signature:** `def chunk_text(text: str, size: int, overlap: int) -> list[str]:`
3. **Invariants:** Raise `ValueError` if `size <= 0` or `overlap < 0` or `overlap >= size`; return `[]` for empty text; stop once the end of `text` is reached.
4. **Failing test:** `assert chunk_text("abcdef", 4, 2) == ["abcd", "cdef"]`.

When you run the test immediately after generating that single function, you catch off-by-one trailing slices (like an unwanted `["ef"]` at the end when `start + size >= len(text)` was forgotten) before building a whole RAG pipeline on top of it.

### Designing a Reusable Prompt Template for Backend Tasks

Once your team agrees on a context-bundle structure, store a lightweight prompt template in your editor snippets or repo `CONTRIBUTING.md` so every engineer supplies the same constraints:

```text
ROLE & RUNTIME: Python 3.12, stdlib + Pydantic v2.9 + httpx 0.27 only.
TASK: <one-sentence goal>
SIGNATURE: <exact def/class signature with type hints>
INVARIANTS:
- <boundary rule 1: e.g., raise ValueError on empty or negative input>
- <error policy: e.g., never catch Exception without re-raising>
- <resource bound: e.g., timeout_s <= 10.0, max_items <= 500>
FAILING TEST:
<paste 1-3 concrete assert statements>
NON-GOALS:
- Do not modify unrelated files or introduce new dependencies.
```

Notice the **NON-GOALS** section. Coding assistants are eager to "be helpful" by refactoring adjacent functions, adding logging frameworks you didn't ask for, or rewriting synchronous callers into `async`. Explicitly stating what *not* to touch keeps diffs small and reviewable.

### Knowing When to Stop Prompting and Write It Yourself

Assistants are force multipliers for well-defined transformations, boilerplate, and test matrices—not a replacement for reading docs when an API behaves unexpectedly. Switch from prompting to direct coding whenever:
1. **Three consecutive repair prompts fail** on the same bug—the assistant is anchoring on a wrong mental model.
2. **The diff is shorter than the prompt**—writing a 10-line helper yourself is faster and 100% under your control.
3. **The code touches security or concurrency boundaries**—auth middleware, secret loading, `asyncio` locks, or SQL parameterization should always be authored or line-by-line verified by you.

### Reading the Demo Output and Edge-Case Matrix

Before running `demo_00.py`, trace what each test case in `run_tests()` is proving:

| Test Case | Input | Expected Behavior | Bug It Catches |
| :--- | :--- | :--- | :--- |
| **Budget overflow** | `max_chars=100` | Raises `ContextBudgetError` | Silent prompt truncation or bloated context windows |
| **Empty input** | `chunk_text("", 4, 2)` | Returns `[]` | Returning `[""]` (an empty chunk indexed into a vector DB) |
| **Short input** | `chunk_text("abc", 5, 2)` | Returns `["abc"]` | Indexing past `len(text)` or dropping texts shorter than `size` |
| **Exact fit** | `chunk_text("abcdef", 4, 2)` | Returns `["abcd", "cdef"]` | Unwanted trailing `["ef"]` when `start + size >= len(text)` is omitted |
| **Invalid overlap** | `(4, 4)`, `(4, 5)`, `(0, 0)` | Raises `ValueError` | Infinite `while` loops or `range(..., 0)` crashes in production |
| **Oversized diff** | `changed_lines=120` | `VerificationGate` rejects | Multi-file one-shot rewrites slipping past incremental review |

## Build it step by step

Save this script as `demo_00.py` and run it with Python 3.10+ (stdlib only). It implements three cooperating components:
1. `ContextBundle`: enforces required contract fields, renders a deterministic prompt, and fails loudly with `ContextBudgetError` if the bundle exceeds `max_chars`.
2. `VerificationGate` + `DiffStep`: enforces a maximum diff size (`max_lines_per_step=40`) and runs a callable verification check before recording a step as passed.
3. `chunk_text`: the bounded, validated target function, exercised by edge-case `assert` tests.

```python
"""Lesson 00 demo: context budgeting, small-step verification gate, and chunk_text."""
from collections.abc import Callable
from dataclasses import dataclass, field


class ContextBudgetError(ValueError):
    """Raised when a context bundle exceeds its character or token budget."""


@dataclass(frozen=True)
class ContextBundle:
    task: str
    signature: str
    invariants: tuple[str, ...]
    failing_test: str
    reference_snippet: str = ""

    def __post_init__(self) -> None:
        if not self.task.strip():
            raise ValueError("task must not be empty")
        if not self.signature.strip():
            raise ValueError("signature must not be empty")
        if not self.invariants:
            raise ValueError("at least one invariant is required")
        if not self.failing_test.strip():
            raise ValueError("failing_test must not be empty")

    def render(self, max_chars: int = 600) -> str:
        parts = [
            f"TASK: {self.task.strip()}",
            f"SIGNATURE: {self.signature.strip()}",
            "INVARIANTS:\n" + "\n".join(f"- {inv.strip()}" for inv in self.invariants),
            f"FAILING TEST:\n{self.failing_test.strip()}",
        ]
        if self.reference_snippet.strip():
            parts.append(f"REFERENCE:\n{self.reference_snippet.strip()}")
        prompt = "\n\n".join(parts)
        if len(prompt) > max_chars:
            raise ContextBudgetError(
                f"Context bundle too large: {len(prompt)} > {max_chars} chars"
            )
        return prompt

    def estimated_tokens(self, max_chars: int = 600) -> int:
        # Rough 4-chars-per-token planning heuristic for English + Python
        return (len(self.render(max_chars=max_chars)) + 3) // 4


@dataclass(frozen=True)
class DiffStep:
    name: str
    changed_lines: int
    check_fn: Callable[[], None]


@dataclass
class VerificationGate:
    max_lines_per_step: int = 40
    passed_steps: list[str] = field(default_factory=list)

    def verify(self, step: DiffStep) -> None:
        if step.changed_lines <= 0:
            raise ValueError(f"{step.name}: changed_lines must be positive")
        if step.changed_lines > self.max_lines_per_step:
            raise ValueError(
                f"{step.name}: diff too large ({step.changed_lines} > {self.max_lines_per_step} lines)"
            )
        step.check_fn()
        self.passed_steps.append(step.name)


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
        chunks.append(text[start : start + size])
        if start + size >= len(text):
            break
    return chunks


def run_tests() -> None:
    # 1. ContextBundle validation and budget enforcement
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
    rendered = bundle.render(max_chars=600)
    assert "TASK:" in rendered and "FAILING TEST:" in rendered
    est_tokens = bundle.estimated_tokens(max_chars=600)
    assert est_tokens > 0

    try:
        bundle.render(max_chars=100)
        raise AssertionError("Expected ContextBudgetError")
    except ContextBudgetError:
        pass

    # 2. chunk_text edge cases
    assert chunk_text("", 4, 2) == []
    assert chunk_text("abc", 5, 2) == ["abc"]
    assert chunk_text("abcdef", 4, 2) == ["abcd", "cdef"]
    assert chunk_text("abcdefg", 4, 2) == ["abcd", "cdef", "efg"]
    assert chunk_text("abcd", 2, 0) == ["ab", "cd"]

    for bad_args in [(0, 0), (-1, 0), (4, -1), (4, 4), (4, 5)]:
        try:
            chunk_text("abcdef", *bad_args)
            raise AssertionError(f"Expected ValueError for {bad_args}")
        except ValueError:
            pass

    # 3. VerificationGate small-step enforcement
    gate = VerificationGate(max_lines_per_step=40)
    gate.verify(DiffStep("step-1-chunk-text", changed_lines=18, check_fn=lambda: None))
    assert gate.passed_steps == ["step-1-chunk-text"]

    try:
        gate.verify(DiffStep("step-2-mega-rewrite", changed_lines=120, check_fn=lambda: None))
        raise AssertionError("Expected ValueError for oversized diff")
    except ValueError:
        pass

    print(f"Context chars: {len(rendered)}, est_tokens: {est_tokens}")
    print("chunk_text('abcdef', 4, 2):", chunk_text("abcdef", 4, 2))
    print("chunk_text('abcdefg', 4, 2):", chunk_text("abcdefg", 4, 2))
    print("Verified steps:", gate.passed_steps)
    print("All Lesson 00 assertions passed.")


if __name__ == "__main__":
    run_tests()
```

Observed output:

```text
Context chars: 358, est_tokens: 90
chunk_text('abcdef', 4, 2): ['abcd', 'cdef']
chunk_text('abcdefg', 4, 2): ['abcd', 'cdef', 'efg']
Verified steps: ['step-1-chunk-text']
All Lesson 00 assertions passed.
```

## Common mistakes and debugging

- **Dumping 10 unrelated files into the prompt:** Extra files dilute attention and cause the assistant to mimic unrelated patterns (e.g., copying an old `requests` call into an `asyncio` module). Trim context to the target module, its types, and one reference example.
- **Accepting multi-file rewrites in one shot:** Large diffs hide subtle regressions and make `git bisect` useless. Revert, break the task into 20–40 line steps, and run your test gate after every step.
- **Fixing symptoms with "try again":** Pasting *"it failed"* without the traceback makes the assistant guess blindly and often introduces a second bug while trying to fix the first. Always paste the exact assertion failure or stack trace.
- **Hallucinated flags or deprecated APIs:** Assistants trained on older code often emit Pydantic v1 `.dict()` / `parse_raw()` instead of v2 `.model_dump()` / `model_validate_json()`, or invent non-existent `httpx` keyword arguments. Pin the library version in your prompt and verify imports.
- **Letting the assistant silently weaken tests or invariants:** When a test fails, an assistant may loosen the assertion (`>= 0` instead of `== 2`) or add a `try/except` fallback so the test "passes." Always inspect test diffs as closely as implementation diffs.

## Interview practice

1. **Question:** How do you decide what context to give a coding assistant for a bug fix?
   - **Answer:** Include the failing test or exact traceback, the function under test, its input/output types, and any non-obvious invariants (such as idempotency or timeout limits). Omit unrelated modules so the model's attention stays focused on the active contract.
2. **Question:** Why do small, tested steps outperform one-shot feature generation?
   - **Answer:** Errors compound across steps. Checking each small diff immediately isolates whether a failure came from a misunderstood requirement, a wrong API, or an edge case, keeping debug time proportional to 20 lines rather than 300 lines.
3. **Question:** Name three common failure modes of AI-generated Python code.
   - **Answer:** Invented or deprecated library APIs (e.g., Pydantic v1 vs v2), overly broad `except Exception` blocks that hide failures, and missing boundary checks (empty inputs, `None`, `overlap >= size`, or resource limits).
4. **Question:** How do you prevent an assistant from introducing unapproved dependencies or incompatible Python syntax?
   - **Answer:** Pin constraints explicitly at the top of the context bundle—Python version, allowed third-party packages with major versions, and error-handling policy—and verify the generated imports against your `pyproject.toml` or `requirements.txt`.
5. **Question:** Why is asking an assistant to generate both the implementation and the tests in the same prompt risky?
   - **Answer:** If the assistant misunderstands a requirement or edge case, it writes tests that encode its own buggy assumptions. Writing or reviewing the failing test cases first anchors the specification independently.
6. **Question:** What should you do when an assistant's third attempt to fix a bug is still failing?
   - **Answer:** Stop iterating on the prompt. Read the failing code yourself, isolate the exact line or assumption that is wrong, and either fix it directly or reset the conversation with a clean, minimal reproduction.

> [!cheatsheet]
> - **Context formula:** Task + Signature + Invariants + Failing Test (+ 1 small reference).
> - **Step size:** One function or one endpoint per prompt (15–40 lines); run checks after every edit.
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

Using a coding assistant well is an engineering discipline: bound the context to signatures, invariants, and tests; pin runtime and library constraints; work in small diffs; and verify every step with runnable checks before moving forward.

---

Next: [Reviewing and Testing AI-Written Code](../01-reviewing-and-testing-ai-written-code/README.md) · Track overview: [Track: AI-Assisted Development and Python for AI](../README.md)
