# Python Habits for AI Work: Types and Data Models

**Track 27: AI-Assisted Development and Python for AI · Lesson 3 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (Python 3.10+)

> [!sixty]
> 1. **Type hints catch bugs before runtime.** Annotating boundaries (`str | None`, `Literal[...]`, `Protocol`) lets static checkers and assistants reason accurately about your code.
> 2. **Validate every model input and output at the boundary.** LLMs return malformed JSON, extra fields, or out-of-range numbers; Pydantic models reject bad payloads with structured errors.
> 3. **Never pass raw `dict[str, Any]` across modules.** Replace untyped dicts with `BaseModel` or `dataclass` schemas so typos fail immediately.
> 4. **Keep configuration typed and secrets masked.** Use `SecretStr` (or custom `__repr__`) so API keys never leak into logs or tracebacks.
> 5. **Enforce constraints in the schema, not only in the prompt.** Use `Field(ge=0.0, le=1.0)` and `Literal[...]` so invalid values cannot slip downstream.

> [!key]
> In AI services, types and Pydantic data models are your safety net: static type hints catch mismatched contracts in your own code, while runtime validation catches unpredictable model outputs at the boundary.

<!-- play: genai-agent-schema -->

## Why this matters

AI applications glue together messy external inputs—user text, environment secrets, and probabilistic JSON from language models. When everything is passed around as `dict[str, Any]`, a renamed key or a confidence score of `"high"` instead of `0.9` silently corrupts downstream logic or crashes deep inside a handler. Strong type hints and validated data models make contracts explicit for both humans and coding assistants.

In this lesson, you will cover:
- Type hints that catch mistakes
- Validated data models for model inputs and outputs
- Configuration and secrets

## How it works

```mermaid
flowchart LR
    A["Raw JSON / Env Vars"] --> B["Pydantic Schema Validation"]
    B -->|Invalid| C["Structured ValidationError (422 / Retry)"]
    B -->|Valid| D["Typed Domain Model"]
    D --> E["Business Logic with Static Type Hints"]
```

### Worked example: validating a triage model output

Suppose a model is prompted to classify support tickets into `billing`, `bug`, or `feature` with a confidence score between `0.0` and `1.0` and a short summary.
- With a plain `json.loads()`, `'{"category": "unknown", "confidence": 1.5, "summary": "ok"}'` succeeds and passes bad data into your database.
- With a Pydantic `TriageResult` using `Literal["billing", "bug", "feature"]`, `Field(ge=0.0, le=1.0)`, and `Field(min_length=5, max_length=120)`, `model_validate_json(...)` rejects all three violations at once and tells you the exact field locations.

Meanwhile, `ServiceSettings` wraps `api_key` in `SecretStr`, so printing or logging settings outputs `**********` instead of the raw secret.

## Build it step by step

Save this script as `demo_02.py` and run it (requires `pydantic` v2). It demonstrates masked secrets in settings and strict validation of both valid and invalid JSON payloads.

```python
"""Lesson 02 demo: typed Pydantic data models and masked settings."""
from typing import Literal
from pydantic import BaseModel, Field, SecretStr, ValidationError, field_validator


class ServiceSettings(BaseModel):
    model_name: str = "gpt-4o-mini"
    timeout_s: float = Field(default=10.0, gt=0.0, le=60.0)
    api_key: SecretStr

    def safe_summary(self) -> str:
        return f"model={self.model_name}, timeout_s={self.timeout_s}, api_key={self.api_key}"


class TriageResult(BaseModel):
    category: Literal["billing", "bug", "feature"]
    confidence: float = Field(ge=0.0, le=1.0)
    summary: str = Field(min_length=5, max_length=120)

    @field_validator("summary")
    @classmethod
    def strip_summary(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("summary cannot be blank")
        return cleaned


def main() -> None:
    settings = ServiceSettings(api_key=SecretStr("sk-live-99887766"))
    print("Settings:", settings.safe_summary())

    good = TriageResult.model_validate_json(
        '{"category": "bug", "confidence": 0.92, "summary": "  502 on /v1/chat  "}'
    )
    print("Validated output:", good.model_dump())

    try:
        TriageResult.model_validate_json(
            '{"category": "unknown", "confidence": 1.5, "summary": "ok"}'
        )
    except ValidationError as exc:
        print("Validation errors:", len(exc.errors()))
        for err in exc.errors():
            print(f" - {err['loc']}: {err['msg']}")


if __name__ == "__main__":
    main()
```

Observed output:

```text
Settings: model=gpt-4o-mini, timeout_s=10.0, api_key=**********
Validated output: {'category': 'bug', 'confidence': 0.92, 'summary': '502 on /v1/chat'}
Validation errors: 3
 - ('category',): Input should be 'billing', 'bug' or 'feature'
 - ('confidence',): Input should be less than or equal to 1
 - ('summary',): String should have at least 5 characters
```

## Common mistakes and debugging

- **Using `dict[str, Any]` everywhere:** Static type checkers cannot catch misspelled keys (`res["confidnce"]`). Use `BaseModel` or `TypedDict`.
- **Logging entire config objects with plain `str` secrets:** One `logger.info(settings)` call leaks API keys into log aggregators. Always use `SecretStr` and `.get_secret_value()` only at the HTTP header boundary.
- **Mixing Pydantic v1 and v2 methods:** In Pydantic v2, use `model_validate_json()` and `model_dump()`, not `parse_raw()` or `.dict()`.
- **Validating only in the prompt:** Asking an LLM *"only return 0 to 1"* is a suggestion, not a guarantee. Enforce it in Python with `Field(ge=0.0, le=1.0)`.

## Interview practice

1. **Question:** What is the difference between static type hints (`mypy`/`pyright`) and Pydantic validation?
   - **Answer:** Static type hints check your Python source code before execution; they do not inspect runtime JSON from users or LLMs. Pydantic validates and coerces untrusted runtime data against those types at the boundary.
2. **Question:** How do you keep API keys safe in Python configuration classes?
   - **Answer:** Load them from environment variables or a secret manager (never commit `.env`), store them as `SecretStr` so `repr`/`str` masks them as `**********`, and call `.get_secret_value()` only when constructing the auth header.
3. **Question:** Why use `Protocol` for model clients in AI services?
   - **Answer:** `Protocol` defines structural typing (duck typing with static verification), allowing tests to pass a `FakeModelClient` without inheriting from a concrete base class.

> [!cheatsheet]
> - **Static types:** `str | None`, `Literal[...]`, `Protocol`, `Annotated[...]`.
> - **Runtime schemas:** `BaseModel`, `Field(ge=..., le=..., min_length=...)`, `@field_validator`.
> - **Parsing JSON:** `Model.model_validate_json(raw_text)` -> catches `ValidationError`.
> - **Secrets:** `SecretStr` masks logs; unwrap with `.get_secret_value()` only at the client boundary.

## Quiz

<details>
<summary>1. Why are static Python type hints alone not enough for LLM JSON outputs?</summary>

Static type hints are erased at runtime and cannot inspect external JSON payloads; you need runtime validation (such as Pydantic's `model_validate_json`) at the boundary.
</details>

<details>
<summary>2. What does `SecretStr` do when you print or format a `ServiceSettings` instance?</summary>

It masks the secret value as `**********` so API keys are not accidentally written to logs or console output.
</details>

<details>
<summary>3. In Pydantic v2, which method parses and validates a JSON string directly into a model?</summary>

`Model.model_validate_json(raw_json)`.
</details>

<details>
<summary>4. What happens if `TriageResult` receives `"confidence": 1.5`?</summary>

Pydantic raises a `ValidationError` reporting that `confidence` must be less than or equal to `1`.
</details>

<details>
<summary>5. Why is `Literal["billing", "bug", "feature"]` better than `str` for a classification label?</summary>

It rejects unexpected strings at the boundary instead of letting an invalid category silently reach downstream business logic or databases.
</details>

<details>
<summary>6. True or False: `Protocol` requires a fake test client to explicitly subclass the production client.</summary>

False. `Protocol` uses structural subtyping—any class implementing the required method signatures satisfies the type checker.
</details>

Practice the full 16-question set: [Quiz: Python Habits for AI Work: Types and Data Models](/practice/quiz/genai-27-02-python-habits-for-ai-work-types-and-data-models/)

## References

- [Python `typing` — Support for type hints](https://docs.python.org/3/library/typing.html)
- [Pydantic v2 Models & Validators documentation](https://docs.pydantic.dev/latest/concepts/models/)
- [PEP 544 — Protocols: Structural subtyping](https://peps.python.org/pep-0544/)

## Summary

Strong Python habits for AI work pair static type hints (`Literal`, `Protocol`, union types) with runtime Pydantic validation and `SecretStr` settings so bad model outputs fail loudly and secrets stay masked.

---

Previous: [Reviewing and Testing AI-Written Code](../01-reviewing-and-testing-ai-written-code/README.md) · Next: [Async Python for Model Calls](../03-async-python-for-model-calls/README.md) · Track overview: [Track: AI-Assisted Development and Python for AI](../README.md)
