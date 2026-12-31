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

In this lesson, you will cover:
- What to look for in a review
- Tests first, then generate
- Keeping ownership of the design

## How it works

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

Writing the spec tests *first*—checking both independent calls and that oversized input raises `ValueError`—catches both bugs immediately.

## Build it step by step

Save this script as `demo_01.py` and run it. It runs the exact same test specification against both the buggy AI-generated function and the reviewed, fixed version.

```python
"""Lesson 01 demo: tests-first catches common AI-written Python bugs."""


# Buggy AI-generated version: mutable default + swallowed error + no size guard
def ai_append_turn_buggy(message: str, history: list[str] = []) -> list[str]:
    try:
        if len(message) > 200:
            raise ValueError("message too long")
        history.append(message.strip())
        return history
    except Exception:
        return history


# Reviewed & fixed version: None default + explicit validation + pure copy
def append_turn_fixed(message: str, history: list[str] | None = None) -> list[str]:
    cleaned = message.strip()
    if not cleaned:
        raise ValueError("message must not be empty")
    if len(cleaned) > 200:
        raise ValueError("message exceeds 200 chars")
    base = list(history) if history is not None else []
    base.append(cleaned)
    return base


def run_spec(fn) -> list[str]:
    failures: list[str] = []
    # 1. Independent calls must not share state
    a = fn("hello")
    b = fn("world")
    if a != ["hello"] or b != ["world"]:
        failures.append(f"shared mutable default: a={a}, b={b}")
    # 2. Oversized input must raise ValueError, not silently succeed
    try:
        fn("x" * 201)
        failures.append("oversized input did not raise ValueError")
    except ValueError:
        pass
    return failures


def main() -> None:
    print("Buggy AI version failures:", run_spec(ai_append_turn_buggy))
    print("Reviewed fixed version failures:", run_spec(append_turn_fixed))


if __name__ == "__main__":
    main()
```

Observed output:

```text
Buggy AI version failures: ["shared mutable default: a=['hello', 'world'], b=['hello', 'world']", 'oversized input did not raise ValueError']
Reviewed fixed version failures: []
```

## Common mistakes and debugging

- **Generating tests *after* reading the AI's code:** You end up testing what the code *does* instead of what it *should* do, mirroring the same blind spots.
- **Ignoring `except Exception` blocks:** Always ask: *"What error is this hiding, and what should the caller actually see?"*
- **Accepting unnecessary abstractions:** Assistants love creating three wrapper classes for a 15-line function. Delete unused layers so the design stays yours.
- **Skipping edge cases in tests:** Always include empty strings, `None`, boundary lengths, and invalid types in your spec.

## Interview practice

1. **Question:** Why is `def f(items: list[str] = [])` dangerous in a backend service?
   - **Answer:** Default argument values are evaluated once when the function is defined, not on each call. Every call that omits `items` mutates the same list, leaking data across requests. Use `items: list[str] | None = None` and copy or initialize inside the function.
2. **Question:** What is the benefit of writing tests before asking an assistant to implement a function?
   - **Answer:** The tests lock in the contract, edge cases, and failure modes independently of the implementation, preventing the assistant's assumptions from shaping the test suite.
3. **Question:** What are your top four items on an AI-code review checklist?
   - **Answer:** (1) Silent error swallowing (`except Exception`), (2) shared mutable state or unclosed resources, (3) missing input validation and bounds, and (4) whether the code fits the team's architecture without unnecessary complexity.

> [!cheatsheet]
> - **Tests-first workflow:** Write failing spec -> Generate code -> Run spec -> Review diff.
> - **Red flags in Python:** `= []` / `= {}` defaults, bare `except:`, `time.sleep` in `async def`, unbounded loops.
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

Reviewing and testing AI-written code works best when tests come first and code review targets Python's classic traps: mutable defaults, swallowed exceptions, missing bounds, and accidental complexity.

---

Previous: [Using a Coding Assistant Well](../00-using-a-coding-assistant-well/README.md) · Next: [Python Habits for AI Work: Types and Data Models](../02-python-habits-for-ai-work-types-and-data-models/README.md) · Track overview: [Track: AI-Assisted Development and Python for AI](../README.md)
