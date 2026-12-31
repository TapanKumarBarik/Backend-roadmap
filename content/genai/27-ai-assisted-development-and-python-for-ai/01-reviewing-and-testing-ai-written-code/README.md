# Reviewing and Testing AI-Written Code

**Track 27: AI-Assisted Development and Python for AI · Lesson 2 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (Python 3.10+)

> [!sixty]
> 1. **Write tests first, then generate.** Tests pin down edge cases and error contracts before the assistant writes a single line of implementation.
> 2. **Review for silent failures.** AI-written code frequently catches `Exception` broadly and returns `None`, `""`, or stale data instead of failing loudly.
> 3. **Watch for Python-specific traps.** Mutable default arguments (`def f(x=[])`), unclosed files/sessions, and blocking I/O inside `async def` slip through casual reads.
> 4. **Verify security and trust boundaries.** Check for hardcoded secrets, unvalidated user strings in prompts/SQL, and missing size limits.
> 5. **Keep ownership of the design.** If you cannot explain why a generated block works, simplify or rewrite it before merging.

> [!key]
> A test written *before* generation acts as an executable specification; reviewing *after* generation means hunting for hidden state, swallowed errors, and boundary bugs that happy-path tests miss.

<!-- play: genai-lc-repair -->

## Why this matters

AI-generated code almost always looks clean and idiomatic at first glance. That polish makes it easy to skim and approve bugs that would never pass a careful review: shared mutable defaults across requests, `except Exception` blocks that mask upstream outages, and missing input bounds that invite memory exhaustion. Writing the test spec first and applying a repeatable review checklist turns code review from guesswork into a fast, reliable gate.

In traditional human code review, you often infer intent from a teammate's style and commit history. With AI-generated code, style is fluent even when logic is subtly broken—so fluency is a false signal of correctness. A disciplined review pairs **pre-written specification tests** (covering boundaries, state isolation, and failure paths) with a **targeted static and structural audit** for Python's classic runtime traps.

In this lesson, you will cover:
- What to look for in a review (state, error handling, bounds, blocking I/O, security)
- Tests first, then generate (executable specifications)
- Keeping ownership of the design (eliminating accidental complexity)

## How it works

Reviewing AI-written code is a two-stage filter: **automated specification tests** run first to catch behavioral regressions, followed by a **human + AST checklist** that catches structural defects (like mutable defaults or blocking calls in `async def`) that single-call unit tests often miss.

```mermaid
flowchart TD
    A["1. Write Failing Spec Tests"] --> B["2. Generate Candidate Implementation"]
    B --> C["3. Run Spec Tests"]
    C -->|Fail| D["4. Inspect Diff & Error"]
    D --> B
    C -->|Pass| E["5. Review Checklist: State, Errors, Bounds, Security"]
    E -->|Issues Found| D
    E -->|Clean| F["6. Merge with Ownership"]
```

### The AI-Code Review Checklist (Python Backend)

Every AI-generated Python diff should be checked against five concrete dimensions:

```mermaid
flowchart LR
    Diff["AI-Generated Diff"] --> State["1. State: No = [] / = {} defaults; copy inputs"]
    Diff --> Errors["2. Errors: No bare except or swallowed Exception"]
    Diff --> Async["3. Async: No time.sleep / requests in async def"]
    Diff --> Bounds["4. Bounds: Max lengths, timeouts, page limits"]
    Diff --> Sec["5. Security: No secrets, SQL/prompt injection"]
```

### Structured Comparison: Review & Testing Approaches for AI Code

| Approach | What It Catches | What It Misses | Effort | Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **Linter + Formatter Only** (`ruff`, `black`) | Syntax errors, unused imports, formatting | Swallowed exceptions, logic bugs, shared mutable state | Very low | Necessary baseline, insufficient alone |
| **Tests Generated *After* Code** | Typos and basic happy-path regressions | Misunderstood requirements, missing edge cases, mirrored blind spots | Low | Risky; tests validate what code *does*, not what it *should* do |
| **Tests-First Spec + Diff Review** | Contract violations, state leaks, boundary errors, silent failures | Subtle concurrency/async blocking if only sync tests run | Medium | **Recommended** default for all production AI-assisted work |
| **Tests-First + AST/Static Audit** | All of the above, plus `= []` defaults, `time.sleep` in `async def`, bare `except:` | Complex multi-service race conditions | Medium | **Best** for AI backend services and CI gates |

### Constructed Engineering Scenario: The Cross-Tenant History Leak

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical):** A developer uses a coding assistant to add a `format_chat_history(message, history=[])` helper to a FastAPI support-bot service. The happy-path unit test calls `format_chat_history("Where is my order?", ["Hi"])` and passes.
>
> **What went wrong:** In production, new conversations omit the `history` argument (`format_chat_history(user_msg)`). Because `history=[]` is bound once at module import time, every new user's message is appended to the *same* in-memory list inside the worker process. Within 10 minutes, Tenant B's chat prompt includes Tenant A's previous order numbers and support questions. Worse, the assistant wrapped the function in `try ... except Exception: return history`, so when Tenant C sent a 50,000-character paste that exceeded the 200-character guard, the `ValueError` was silently swallowed and the function returned the shared list anyway.
>
> **Root cause:** No test called the function twice without `history`, no test asserted that oversized input raised `ValueError`, and nobody checked the diff for mutable defaults or broad `except Exception` blocks.
>
> **Fix:** Replace `history: list[str] = []` with `history: list[str] | None = None`, copy `list(history)` before appending so the caller's list is never mutated in place, remove the broad `try/except`, and add both a two-call isolation test and an AST check in CI to reject mutable defaults.

### Worked example: the hidden mutable default and swallowed error

Suppose you ask an assistant for a helper `append_turn(message, history)` that adds a user message to a chat history list with a 200-character limit. A plausible-looking AI draft might write:

```python
def ai_append_turn_buggy(message: str, history: list[str] = []) -> list[str]:
    try:
        if len(message) > 200:
            raise ValueError("message too long")
        history.append(message.strip())
        return history
    except Exception:
        return history
```

Two bugs hide in plain sight:
1. `history: list[str] = []` is evaluated once at function definition time, so every caller that omits `history` shares and mutates the same list.
2. `except Exception: return history` catches the `ValueError` it just raised, silently ignoring oversized messages!

Writing the spec tests *first*—checking independent calls, non-mutation of caller lists, blank inputs, and that oversized input raises `ValueError`—catches all of these bugs immediately.

### Four Additional Traps in AI-Generated Python

Beyond mutable defaults and swallowed exceptions, watch for these four patterns during diff review:
1. **Unbounded memory accumulation:** Caching results in a module-level `dict` (`_CACHE = {}`) with no `maxsize` or TTL; under production traffic, memory grows until the container is `OOMKilled`. Use `functools.lru_cache(maxsize=...)` or an explicit bounded cache.
2. **String formatting in prompts or SQL:** Building SQL with `f"SELECT * FROM docs WHERE id = '{doc_id}'"` or embedding raw user input into system prompts without delimiters. Always use parameterized queries (`?` / `$1`) and clear structural delimiters for untrusted user text.
3. **Unclosed resources on error paths:** Opening files, temp directories, or HTTP clients without `with` / `async with` blocks leaks file descriptors when an exception is raised mid-function.
4. **Silent `None` returns instead of raising:** Returning `None` when a config key or upstream field is missing shifts the crash downstream (`AttributeError: 'NoneType' object has no attribute ...`), making root-cause debugging much harder.

### Automating the Review Gate in CI

You don't have to rely on memory to catch these traps. Pair `pytest` with a fast `ruff` configuration in `pyproject.toml`:

```toml
[tool.ruff.lint]
select = [
  "E", "F",     # pycodestyle & pyflakes
  "B006",       # mutable-argument-default (= [], = {})
  "BLE001",     # blind-except (except Exception:)
  "ASYNC",      # async anti-patterns (blocking calls in async def)
]
```

And in `demo_01.py` below, we build a zero-dependency AST auditor using Python's built-in `ast` module so you can see exactly how static rules inspect a syntax tree without executing untrusted code.

### Spec Matrix: What `run_spec()` Verifies

| Spec Check | What It Does | `ai_append_turn_buggy` | `append_turn_fixed` |
| :--- | :--- | :--- | :--- |
| **Independent calls** | Calls `fn("hello")` then `fn("world")` | Fails (`['hello', 'world']`) | Passes (`['hello']`, `['world']`) |
| **Caller list isolation** | Passes `existing = ["hi"]`, checks `existing` unchanged | Fails (mutates `existing`) | Passes (copies `list(history)`) |
| **Blank input guard** | Calls `fn("   ")` | Fails (appends `""`) | Passes (raises `ValueError`) |
| **Exact boundary (200)** | Calls `fn("x" * 200)` | Fails (shared list has 4 items) | Passes (returns 1-item list) |
| **Oversized guard (201)** | Calls `fn("x" * 201)` | Fails (swallows `ValueError`) | Passes (raises `ValueError`) |

## Build it step by step

Save this script as `demo_01.py` and run it with Python 3.10+ (stdlib only). It combines:
1. `ai_append_turn_buggy` vs `append_turn_fixed` evaluated against the same `run_spec()` contract suite.
2. `audit_python_source(source)` using Python's built-in `ast` module to automatically flag mutable default arguments, swallowed `except Exception:` / bare `except:` blocks, and blocking `time.sleep()` inside `async def`.

```python
"""Lesson 01 demo: tests-first spec verification and AST-based AI code review."""
import ast
from dataclasses import dataclass


# Buggy AI-generated version: mutable default + swallowed error + no empty guard
def ai_append_turn_buggy(message: str, history: list[str] = []) -> list[str]:
    try:
        if len(message) > 200:
            raise ValueError("message too long")
        history.append(message.strip())
        return history
    except Exception:
        return history


# Reviewed & fixed version: None default + explicit validation + defensive copy
def append_turn_fixed(message: str, history: list[str] | None = None) -> list[str]:
    cleaned = message.strip()
    if not cleaned:
        raise ValueError("message must not be empty")
    if len(cleaned) > 200:
        raise ValueError("message exceeds 200 chars")
    base = list(history) if history is not None else []
    base.append(cleaned)
    return base


@dataclass(frozen=True)
class AuditFinding:
    line: int
    rule: str
    detail: str


def audit_python_source(source: str) -> list[AuditFinding]:
    """Static AST review for common AI-generated Python traps."""
    tree = ast.parse(source)
    findings: list[AuditFinding] = []

    for node in ast.walk(tree):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            all_defaults = list(node.args.defaults) + [
                d for d in node.args.kw_defaults if d is not None
            ]
            for default in all_defaults:
                if isinstance(default, (ast.List, ast.Dict, ast.Set)):
                    findings.append(
                        AuditFinding(
                            node.lineno,
                            "mutable-default",
                            f"Function '{node.name}' uses a mutable default argument",
                        )
                    )

        if isinstance(node, ast.ExceptHandler):
            is_bare = node.type is None
            is_broad = isinstance(node.type, ast.Name) and node.type.id == "Exception"
            has_raise = any(isinstance(child, ast.Raise) for child in ast.walk(node))
            if (is_bare or is_broad) and not has_raise:
                findings.append(
                    AuditFinding(
                        node.lineno,
                        "swallowed-exception",
                        "Broad/bare except block without re-raise may hide failures",
                    )
                )

        if isinstance(node, ast.AsyncFunctionDef):
            for child in ast.walk(node):
                if (
                    isinstance(child, ast.Call)
                    and isinstance(child.func, ast.Attribute)
                    and isinstance(child.func.value, ast.Name)
                    and child.func.value.id == "time"
                    and child.func.attr == "sleep"
                ):
                    findings.append(
                        AuditFinding(
                            child.lineno,
                            "blocking-sleep-in-async",
                            f"Blocking time.sleep() inside async def '{node.name}'",
                        )
                    )

    return sorted(findings, key=lambda f: (f.line, f.rule))


def run_spec(fn) -> list[str]:
    failures: list[str] = []
    # 1. Independent calls must not share state
    a = fn("hello")
    b = fn("world")
    if a != ["hello"] or b != ["world"]:
        failures.append(f"shared mutable default: a={a}, b={b}")

    # 2. Caller's existing list must not be mutated in place
    existing = ["hi"]
    updated = fn("there", existing)
    if existing != ["hi"] or updated != ["hi", "there"]:
        failures.append(f"mutated caller list: existing={existing}, updated={updated}")

    # 3. Empty/whitespace input must raise ValueError
    try:
        fn("   ")
        failures.append("blank input did not raise ValueError")
    except ValueError:
        pass

    # 4. Exact boundary (200 chars) succeeds; 201 chars raises ValueError
    if len(fn("x" * 200)) != 1:
        failures.append("200-char boundary failed")
    try:
        fn("x" * 201)
        failures.append("oversized input did not raise ValueError")
    except ValueError:
        pass

    return failures


SAMPLE_BAD_AI_CODE = """
import time

def bad_cache(item, items=[]):
    items.append(item)
    return items

async def bad_retry():
    try:
        time.sleep(0.5)
    except Exception:
        return None
"""

SAMPLE_CLEAN_CODE = """
import asyncio

def safe_cache(item: str, items: list[str] | None = None) -> list[str]:
    out = list(items) if items is not None else []
    out.append(item)
    return out

async def safe_retry() -> None:
    await asyncio.sleep(0.5)
"""


def main() -> None:
    buggy_failures = run_spec(ai_append_turn_buggy)
    fixed_failures = run_spec(append_turn_fixed)
    assert len(buggy_failures) == 5, f"Expected 5 failures, got {buggy_failures}"
    assert fixed_failures == [], f"Unexpected failures: {fixed_failures}"

    bad_findings = audit_python_source(SAMPLE_BAD_AI_CODE)
    clean_findings = audit_python_source(SAMPLE_CLEAN_CODE)
    assert [f.rule for f in bad_findings] == [
        "mutable-default",
        "blocking-sleep-in-async",
        "swallowed-exception",
    ]
    assert clean_findings == []

    print("Buggy AI version failures:", buggy_failures)
    print("Reviewed fixed version failures:", fixed_failures)
    print("AST audit findings on bad AI code:")
    for finding in bad_findings:
        print(f" - L{finding.line} [{finding.rule}]: {finding.detail}")
    print("AST audit findings on clean code:", clean_findings)
    print("All Lesson 01 assertions passed.")


if __name__ == "__main__":
    main()
```

Observed output:

```text
Buggy AI version failures: ["shared mutable default: a=['hello', 'world'], b=['hello', 'world']", "mutated caller list: existing=['hi', 'there'], updated=['hi', 'there']", 'blank input did not raise ValueError', '200-char boundary failed', 'oversized input did not raise ValueError']
Reviewed fixed version failures: []
AST audit findings on bad AI code:
 - L4 [mutable-default]: Function 'bad_cache' uses a mutable default argument
 - L10 [blocking-sleep-in-async]: Blocking time.sleep() inside async def 'bad_retry'
 - L11 [swallowed-exception]: Broad/bare except block without re-raise may hide failures
AST audit findings on clean code: []
All Lesson 01 assertions passed.
```

## Common mistakes and debugging

- **Generating tests *after* reading the AI's code:** You end up testing what the code *does* instead of what it *should* do, mirroring the same blind spots and missing error contracts.
- **Ignoring `except Exception` blocks:** Always ask: *"What error is this hiding, and what should the caller actually see?"* If an exception is caught only to log, re-raise it or convert it into an explicit domain/HTTP error.
- **Mutating caller-supplied collections in place:** Even without a mutable default `=[]`, calling `history.append(...)` mutates the caller's list as a side effect. Copy with `list(history)` at the boundary when a pure return value is expected.
- **Accepting unnecessary abstractions:** Assistants love creating three wrapper classes, a factory, and a custom metaclass for a 15-line function. Delete unused layers so the design stays yours and remains easy to debug.
- **Skipping boundary and negative tests:** Always include empty strings, whitespace-only strings, `None`, exact boundary lengths (`200` vs `201`), and invalid types in your spec.

## Interview practice

1. **Question:** Why is `def f(items: list[str] = [])` dangerous in a backend service?
   - **Answer:** Default argument values are evaluated once when the function is defined, not on each call. Every call that omits `items` mutates the same list, leaking data across requests. Use `items: list[str] | None = None` and copy or initialize inside the function.
2. **Question:** What is the benefit of writing tests before asking an assistant to implement a function?
   - **Answer:** The tests lock in the contract, edge cases, and failure modes independently of the implementation, preventing the assistant's assumptions from shaping the test suite.
3. **Question:** What are your top four items on an AI-code review checklist?
   - **Answer:** (1) Silent error swallowing (`except Exception`), (2) shared mutable state or unclosed resources, (3) missing input validation and bounds, and (4) whether the code fits the team's architecture without unnecessary complexity.
4. **Question:** How can you catch AI-introduced Python anti-patterns automatically in CI before human review?
   - **Answer:** Combine `pytest` spec tests with static rules (`ruff` rules like `B006` for mutable defaults and `BLE001` for blind `except Exception`, `mypy`/`pyright` for type mismatches, and custom `ast` checks if needed).
5. **Question:** Why is `history.append(x)` inside a helper function risky even if the default is `None`?
   - **Answer:** If a caller passes an existing `history` list, mutating it in place creates hidden side effects for the caller—especially if a later validation step fails or the caller reuses the list. Copying (`list(history)`) keeps the helper predictable.
6. **Question:** What does "keeping ownership of the design" mean in practice when reviewing a 60-line assistant PR?
   - **Answer:** It means you can explain every branch, error path, and dependency; you strip out speculative abstractions the assistant added; and you reject anything you couldn't confidently debug during an incident.

> [!cheatsheet]
> - **Tests-first workflow:** Write failing spec -> Generate code -> Run spec -> Review diff.
> - **Red flags in Python:** `= []` / `= {}` defaults, bare `except:`, `time.sleep` in `async def`, unbounded loops.
> - **Pure boundary rule:** Copy caller collections (`list(history)`) and validate stripped inputs.
> - **Ownership rule:** Never merge code you cannot debug at 2 a.m.

## Quiz

<details>
<summary>1. Why should you write tests before asking an assistant to generate the implementation?</summary>

Because tests written first encode your requirements and edge cases objectively, whereas tests written after the code tend to validate whatever bugs the assistant wrote.
</details>

<details>
<summary>2. What is wrong with `except Exception: return history` in `ai_append_turn_buggy`?</summary>

It catches the `ValueError` raised for oversized input and returns `history` silently, hiding the validation failure from the caller.
</details>

<details>
<summary>3. How do you fix a mutable default argument in Python?</summary>

Use `None` as the default (`history: list[str] | None = None`) and create a new list inside the function body (`base = list(history) if history is not None else []`).
</details>

<details>
<summary>4. What does "keeping ownership of the design" mean when using a coding assistant?</summary>

You decide module boundaries, data contracts, and error semantics; you reject over-engineered abstractions and only merge code you understand and can maintain.
</details>

<details>
<summary>5. Which test cases catch the most common AI-generated Python bugs?</summary>

Empty inputs, boundary lengths, repeated independent calls (to catch shared state), and invalid inputs that must raise specific exceptions.
</details>

<details>
<summary>6. True or False: If all happy-path tests pass and the linter is clean, AI-written code is safe to merge without line-by-line review.</summary>

False. Linters and happy-path tests miss logic bugs, swallowed exceptions, security issues, and subtle resource leaks.
</details>

Practice the full 16-question set: [Quiz: Reviewing and Testing AI-Written Code](/practice/quiz/genai-27-01-reviewing-and-testing-ai-written-code/)

## References

- [Python FAQ: Why are default values shared between objects?](https://docs.python.org/3/faq/programming.html#why-are-default-values-shared-between-objects)
- [Python Errors and Exceptions tutorial](https://docs.python.org/3/tutorial/errors.html)
- [pytest: Getting Started](https://docs.pytest.org/en/stable/getting-started.html)

## Summary

Reviewing and testing AI-written code works best when tests come first and code review targets Python's classic traps: mutable defaults, swallowed exceptions, in-place mutation, missing bounds, and accidental complexity.

---

Previous: [Using a Coding Assistant Well](../00-using-a-coding-assistant-well/README.md) · Next: [Python Habits for AI Work: Types and Data Models](../02-python-habits-for-ai-work-types-and-data-models/README.md) · Track overview: [Track: AI-Assisted Development and Python for AI](../README.md)
