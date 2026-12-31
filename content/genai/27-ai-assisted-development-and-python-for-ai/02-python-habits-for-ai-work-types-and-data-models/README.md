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

Static types (`mypy`, `pyright`) and runtime schemas (`Pydantic v2` or validated `dataclass` boundaries) solve two different halves of the problem. Static type checkers verify that *your* functions pass the right shapes to each other before the code ever runs. Runtime validators inspect *untrusted bytes* arriving from HTTP requests, environment variables, and LLM JSON completions—turning silent data corruption into immediate, structured `422` or `502` errors.

In this lesson, you will cover:
- Type hints that catch mistakes (`Literal`, `Protocol`, union types)
- Validated data models for model inputs and outputs (Pydantic v2 vs `dataclasses` vs `TypedDict`)
- Configuration and secrets (`SecretStr` masking and boundary unwrapping)

## How it works

### Static Verification vs. Runtime Boundary Validation

Every AI service has an **untrusted boundary** (HTTP JSON, `.env` config, LLM text output) and a **typed core** (prompt builders, business rules, database writes). Validation happens once at the boundary so the core only ever sees clean, immutable domain objects:

```mermaid
flowchart LR
    A["Raw JSON / Env Vars"] --> B["Boundary Schema Validation"]
    B -->|Invalid| C["Structured ValidationError (422 / Retry)"]
    B -->|Valid| D["Typed Domain Model"]
    D --> E["Business Logic with Static Type Hints"]
```

### Structural Typing with `Protocol` for Testability

Instead of coupling your service to a concrete OpenAI/Anthropic SDK class, define a `Protocol` with the exact method signature you need. Both the production HTTP client and an in-memory `FakeModelClient` satisfy the contract without sharing a base class:

```mermaid
flowchart TD
    Route["FastAPI Route / Handler"] -->|depends on| Proto["ModelClient (Protocol): classify(text) -> str"]
    Prod["LiveHttpModelClient"] -.->|implements| Proto
    Fake["FakeModelClient (Unit Tests)"] -.->|implements| Proto
```

### Structured Comparison: Pydantic v2 vs. `dataclasses` vs. `TypedDict`

| Feature | Pydantic v2 (`BaseModel`) | Standard `dataclass` | `TypedDict` |
| :--- | :--- | :--- | :--- |
| **Runtime JSON parsing & coercion** | Built-in (`model_validate_json`), fast Rust core | Manual (`__post_init__` + `json.loads`) | None (erased at runtime; plain `dict`) |
| **Field constraints** (`ge=0`, `min_length=5`) | Declarative via `Field(...)` | Manual checks in `__post_init__` | Not supported |
| **Error aggregation** | Collects all field errors in `ValidationError` | Fails on first `raise` unless written manually | Not supported |
| **Secret masking** | Built-in `SecretStr` | Custom wrapper class needed | Not supported |
| **Dependencies & overhead** | External package (`pydantic`) | Python stdlib (`dataclasses`) | Python stdlib (`typing`) |
| **Best used for** | HTTP request/response schemas, LLM JSON outputs, `BaseSettings` | Internal domain objects, stdlib-only tools, immutable value types | Typing legacy `dict` payloads incrementally |

### Production Pydantic v2 Patterns for AI Boundaries

In a production FastAPI/Pydantic v2 service, three tools cover 95% of boundary needs:
1. **`ConfigDict(extra="forbid", str_strip_whitespace=True)`:** Rejects hallucinated extra keys from LLMs and normalizes accidental leading/trailing whitespace.
2. **`Field(...)` + `Annotated[...]`:** Enforces numeric ranges (`ge=0.0, le=1.0`), string lengths (`min_length=5, max_length=120`), and reusable domain types (`Confidence = Annotated[float, Field(ge=0.0, le=1.0)]`).
3. **`TypeAdapter(list[TriageResult])`:** Validates top-level JSON arrays or union types (`TriageResult | EscalationResult`) without needing a wrapper `BaseModel`.

```python
from typing import Annotated, Literal
from pydantic import BaseModel, ConfigDict, Field, SecretStr, TypeAdapter

Confidence = Annotated[float, Field(ge=0.0, le=1.0)]

class TriageResult(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    category: Literal["billing", "bug", "feature"]
    confidence: Confidence
    summary: str = Field(min_length=5, max_length=120)

# Parsing a batch of results directly with TypeAdapter:
batch_adapter = TypeAdapter(list[TriageResult])
```

### Handling LLM Output Repair Loops Safely

When `model_validate_json(raw)` raises `ValidationError`, you have two options depending on your latency budget:
- **Fail fast (`502 Bad Gateway`):** Best for synchronous user-facing APIs where retrying another 2-second LLM call would blow the SLO. Log `exc.errors()` for prompt debugging and return a clean `502`.
- **Single bounded repair retry:** Best for background extraction pipelines. Send the exact `exc.errors()` summary back to the model once (*"Fix these validation errors: confidence must be <= 1.0"*), then fail loudly if the second attempt still fails validation.

### Designing Safe Settings with Environment Variables

Never load `os.environ["API_KEY"]` ad hoc inside route handlers. Centralize configuration in a single frozen settings object instantiated at startup:
- Missing required keys fail immediately on container boot—not 20 minutes later on the first user request.
- Storing keys in `SecretStr` / `SecretString` ensures `repr(settings)`, `str(settings)`, and structured exception logs print `**********` instead of the raw credential.
- Only unwrap `.get_secret_value()` at the single place that constructs the `Authorization: Bearer ...` header.

### Constructed Engineering Scenario: The Secret Leak & `bool`-as-`float` Bug

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical):** A support-triage worker parses LLM JSON with `json.loads(raw)` into a plain `dict` and logs `logger.info("Using config: %s", settings)` on startup. Two incidents hit in the same week:
>
> **What went wrong:** First, a developer added `print(settings)` during a staging debug session, and the plain `str` `api_key` was shipped to the centralized log aggregator—requiring an emergency key rotation. Second, the LLM returned `{"category": "bug", "confidence": true, "summary": "Checkout 500"}` after a prompt tweak. Because `isinstance(True, (int, float))` is `True` in Python (`bool` subclasses `int`), a naive `isinstance(val, (int, float))` check accepted `True` as `1.0`, routing low-confidence tickets straight to urgent paging.
>
> **Root cause:** Secrets were stored as plain `str` without masking, and untrusted LLM JSON was checked with ad-hoc `isinstance` logic instead of a strict boundary schema.
>
> **Fix:** Wrap secrets in `SecretStr` (or a `SecretString` wrapper whose `__repr__`/`__str__` returns `**********`), reject `bool` explicitly before numeric checks (or use Pydantic v2 strict mode), and validate all LLM JSON through a single schema parser at the boundary.

### Worked example: validating a triage model output

Suppose a model is prompted to classify support tickets into `billing`, `bug`, or `feature` with a confidence score between `0.0` and `1.0` and a short summary.
- With a plain `json.loads()`, `'{"category": "unknown", "confidence": 1.5, "summary": "ok"}'` succeeds and passes bad data into your database.
- With a strict `TriageResult` boundary validator enforcing `Literal["billing", "bug", "feature"]`, `0.0 <= confidence <= 1.0`, `5 <= len(summary) <= 120`, and no extra keys, `from_json(...)` rejects all four violations at once and reports the exact field locations.

Meanwhile, `ServiceSettings` wraps `api_key` in `SecretString`, so printing or logging settings outputs `**********` instead of the raw secret.

## Build it step by step

Save this script as `demo_02.py` and run it with Python 3.10+ (stdlib only—zero external packages required). It implements:
1. `SecretString`: masks `__repr__` and `__str__` as `**********` while exposing `.get_secret_value()` only at the client boundary.
2. `ServiceSettings`: immutable `dataclass(frozen=True)` with `__post_init__` bounds validation.
3. `TriageResult.from_json`: a strict boundary validator (mirroring Pydantic v2's `ValidationError` and `extra="forbid"`) that aggregates all field errors and catches Python's `isinstance(True, int)` trap.
4. `ModelClient(Protocol)` + `FakeModelClient`: structural typing verified with `@runtime_checkable`.

```python
"""Lesson 02 demo: stdlib typed data models, boundary validation, SecretString, and Protocol."""
from dataclasses import dataclass
import json
from typing import Literal, Protocol, runtime_checkable


class SecretString:
    """Masks sensitive values in logs, reprs, and tracebacks."""

    def __init__(self, value: str) -> None:
        if not value or not value.strip():
            raise ValueError("secret value must not be empty")
        self._value = value

    def get_secret_value(self) -> str:
        return self._value

    def __repr__(self) -> str:
        return "SecretString('**********')"

    def __str__(self) -> str:
        return "**********"


@dataclass(frozen=True)
class ServiceSettings:
    api_key: SecretString
    model_name: str = "gpt-4o-mini"
    timeout_s: float = 10.0

    def __post_init__(self) -> None:
        if not self.model_name.strip():
            raise ValueError("model_name must not be empty")
        if not (0.0 < self.timeout_s <= 60.0):
            raise ValueError("timeout_s must be in (0.0, 60.0]")

    def safe_summary(self) -> str:
        return f"model={self.model_name}, timeout_s={self.timeout_s}, api_key={self.api_key}"


class SchemaValidationError(ValueError):
    def __init__(self, errors: list[tuple[str, str]]) -> None:
        self.errors = errors
        msg = "; ".join(f"{loc}: {detail}" for loc, detail in errors)
        super().__init__(msg)


Category = Literal["billing", "bug", "feature"]
ALLOWED_CATEGORIES: frozenset[str] = frozenset({"billing", "bug", "feature"})
ALLOWED_FIELDS: frozenset[str] = frozenset({"category", "confidence", "summary"})


@dataclass(frozen=True)
class TriageResult:
    category: Category
    confidence: float
    summary: str

    @classmethod
    def from_json(cls, raw_json: str) -> "TriageResult":
        try:
            data = json.loads(raw_json)
        except json.JSONDecodeError as exc:
            raise SchemaValidationError([("$", f"Invalid JSON: {exc.msg}")]) from exc

        if not isinstance(data, dict):
            raise SchemaValidationError([("$", "Expected JSON object")])

        errors: list[tuple[str, str]] = []
        extra = set(data.keys()) - ALLOWED_FIELDS
        if extra:
            errors.append(("$", f"Unexpected fields: {sorted(extra)}"))

        cat = data.get("category")
        if cat not in ALLOWED_CATEGORIES:
            errors.append(("category", "Input should be 'billing', 'bug', or 'feature'"))

        conf = data.get("confidence")
        # Note: in Python isinstance(True, int) is True, so explicitly reject bool
        if isinstance(conf, bool) or not isinstance(conf, (int, float)):
            errors.append(("confidence", "Input should be a number"))
        elif not (0.0 <= float(conf) <= 1.0):
            errors.append(("confidence", "Input should be between 0.0 and 1.0"))

        summ = data.get("summary")
        if not isinstance(summ, str):
            errors.append(("summary", "Input should be a string"))
        else:
            cleaned = summ.strip()
            if len(cleaned) < 5 or len(cleaned) > 120:
                errors.append(("summary", "String length must be between 5 and 120"))

        if errors:
            raise SchemaValidationError(errors)

        return cls(category=cat, confidence=float(conf), summary=summ.strip())


@runtime_checkable
class ModelClient(Protocol):
    def classify(self, text: str) -> str: ...


class FakeModelClient:
    def classify(self, text: str) -> str:
        return '{"category": "bug", "confidence": 0.92, "summary": "  502 on /v1/chat  "}'


def run_tests() -> None:
    # 1. Secret masking
    secret = SecretString("sk-live-99887766")
    settings = ServiceSettings(api_key=secret)
    summary = settings.safe_summary()
    assert "sk-live" not in summary
    assert "sk-live" not in repr(settings)
    assert secret.get_secret_value() == "sk-live-99887766"

    # 2. Structural typing via Protocol (no inheritance required)
    client: ModelClient = FakeModelClient()
    assert isinstance(client, ModelClient)

    # 3. Valid JSON boundary parsing + normalization
    raw_ok = client.classify("502 error")
    result = TriageResult.from_json(raw_ok)
    assert result == TriageResult(category="bug", confidence=0.92, summary="502 on /v1/chat")

    # 4. Multi-field validation errors + bool trap + extra fields
    try:
        TriageResult.from_json(
            '{"category": "unknown", "confidence": 1.5, "summary": "ok", "extra": 1}'
        )
        raise AssertionError("Expected SchemaValidationError")
    except SchemaValidationError as exc:
        assert len(exc.errors) == 4, f"Expected 4 errors, got {exc.errors}"

    try:
        TriageResult.from_json('{"category": "bug", "confidence": true, "summary": "valid text"}')
        raise AssertionError("Expected SchemaValidationError for bool confidence")
    except SchemaValidationError as exc:
        assert exc.errors == [("confidence", "Input should be a number")]

    print("Settings:", summary)
    print("Validated output:", result)
    print("Multi-error count:", 4)
    print("All Lesson 02 assertions passed.")


if __name__ == "__main__":
    run_tests()
```

Observed output:

```text
Settings: model=gpt-4o-mini, timeout_s=10.0, api_key=**********
Validated output: TriageResult(category='bug', confidence=0.92, summary='502 on /v1/chat')
Multi-error count: 4
All Lesson 02 assertions passed.
```

## Common mistakes and debugging

- **Using `dict[str, Any]` everywhere:** Static type checkers cannot catch misspelled keys (`res["confidnce"]`). Use `BaseModel`, `dataclass`, or `TypedDict`.
- **Logging entire config objects with plain `str` secrets:** One `logger.info(settings)` or exception traceback call leaks API keys into log aggregators. Always use `SecretStr` / `SecretString` and call `.get_secret_value()` only at the HTTP header boundary.
- **Mixing Pydantic v1 and v2 methods:** Assistants often emit deprecated v1 `.dict()`, `.json()`, or `.parse_raw()`. In Pydantic v2, use `.model_dump()`, `.model_dump_json()`, and `.model_validate_json()`.
- **Validating only in the prompt:** Asking an LLM *"only return 0 to 1"* is a suggestion, not a guarantee. Enforce it in Python with `Field(ge=0.0, le=1.0)` or explicit bounds checks.
- **Forgetting `bool` is a subclass of `int` in Python:** `isinstance(True, (int, float))` evaluates to `True`. Always guard numeric boundary checks with `not isinstance(val, bool)` when parsing untrusted JSON manually.

## Interview practice

1. **Question:** What is the difference between static type hints (`mypy`/`pyright`) and Pydantic validation?
   - **Answer:** Static type hints check your Python source code before execution; they do not inspect runtime JSON from users or LLMs. Pydantic validates and coerces untrusted runtime data against those types at the boundary.
2. **Question:** How do you keep API keys safe in Python configuration classes?
   - **Answer:** Load them from environment variables or a secret manager (never commit `.env`), store them as `SecretStr` so `repr`/`str` masks them as `**********`, and call `.get_secret_value()` only when constructing the auth header.
3. **Question:** Why use `Protocol` for model clients in AI services?
   - **Answer:** `Protocol` defines structural typing (duck typing with static verification), allowing tests to pass a `FakeModelClient` without inheriting from a concrete base class.
4. **Question:** When would you choose a `dataclass` over a Pydantic `BaseModel`, and vice versa?
   - **Answer:** Use Pydantic `BaseModel` at untrusted I/O boundaries (HTTP requests/responses, LLM JSON outputs, env settings) where you want declarative constraints and structured error aggregation. Use `dataclass(frozen=True)` for internal domain objects or stdlib-only libraries where data is already validated.
5. **Question:** Why set `extra="forbid"` on schemas that parse LLM tool arguments or structured outputs?
   - **Answer:** If a model hallucinates a misspelled field name (e.g., `"confidance": 0.9` alongside a default), silent ignoring masks the mistake. `extra="forbid"` turns unexpected keys into an immediate `ValidationError` you can log or retry.
6. **Question:** What is the Python `bool`-is-`int` trap when validating JSON numbers?
   - **Answer:** In Python, `bool` inherits from `int`, so `isinstance(True, (int, float))` is `True` and `float(True)` is `1.0`. Manual validators must reject `isinstance(v, bool)` before checking `(int, float)`.

> [!cheatsheet]
> - **Static types:** `str | None`, `Literal[...]`, `Protocol`, `Annotated[...]`.
> - **Runtime schemas:** `BaseModel`, `Field(ge=..., le=..., min_length=...)`, `ConfigDict(extra="forbid")`.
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

Strong Python habits for AI work pair static type hints (`Literal`, `Protocol`, union types) with runtime boundary validation and `SecretStr` settings so bad model outputs fail loudly and secrets stay masked.

---

Previous: [Reviewing and Testing AI-Written Code](../01-reviewing-and-testing-ai-written-code/README.md) · Next: [Async Python for Model Calls](../03-async-python-for-model-calls/README.md) · Track overview: [Track: AI-Assisted Development and Python for AI](../README.md)
