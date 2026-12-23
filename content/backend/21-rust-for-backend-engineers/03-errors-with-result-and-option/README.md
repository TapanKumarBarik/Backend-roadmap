# Errors with Result and Option

<!-- hero: hld -->
**Track 21: Rust for Backend Engineers · Lesson 4 of 8** · Prerequisites: [Types, Enums and Pattern Matching](../02-types-enums-and-pattern-matching/README.md)

> [!sixty]
> 1. **Rust has no `null` and no exceptions.** Absence is modeled with `Option<T>` (`Some(T)` | `None`), and recoverable failures are modeled with `Result<T, E>` (`Ok(T)` | `Err(E)`).
> 2. **The `?` operator propagates errors cleanly.** Placing `?` after a `Result` or `Option` unwraps the success value or immediately returns the error/none—converting error types automatically via `From`.
> 3. **Never call `.unwrap()` or `.expect()` on untrusted or runtime I/O paths.** Panicking inside an HTTP handler aborts the task (and can crash a worker thread), turning a recoverable 400/503 into a dropped connection.
> 4. **Use `thiserror` for libraries/domain errors and `anyhow` for applications/CLIs.** `thiserror` derives `std::error::Error` and `From` for structured typed enums; `anyhow::Result<T>` gives ergonomic context-rich errors in binaries.
> 5. **Map domain errors to HTTP status codes at the boundary.** Keep your core business logic returning typed `AppError` enums, and translate them to `400`, `404`, `409`, or `500` in one central `IntoResponse` implementation.

## Roadmap

In production backends, unhandled `null`s and uncaught exceptions are the leading cause of `500` errors and silent data corruption. Rust forces every fallible operation—database queries, JSON parsing, env var lookups—into the function's return type.

After this lecture you will be able to:
- Distinguish between `Option<T>` (optionality), `Result<T, E>` (recoverable failure), and `panic!` (unrecoverable bug).
- Chain and propagate errors concisely with `?`, `.map_err()`, `.ok_or_else()`, and combinators.
- Design structured domain error enums with `thiserror` and attach operational context with `anyhow`.
- Enforce a zero-`.unwrap()` policy in request handlers using Clippy.

> [!key]
> Errors in Rust are values, not control-flow jumps: if a function can fail, its signature tells you—and the compiler forces you to handle or propagate it.

---

## Why This Matters

In Python or Java, any function can throw an undocumented exception or return `null` silently. You only discover missing error handling when a user triggers that branch in production.

In Rust, `Result<T, E>` and `Option<T>` make failure paths explicit in the type signature. Combined with `?` and `thiserror`, you get Go-like explicitness without `if err != nil` boilerplate on every third line.

---

## 1. Architectural Mental Model: `Option`, `Result`, and `panic!`

Rust divides unexpected outcomes into three distinct buckets:

```mermaid
flowchart TD
    Outcome["Function Outcome"] --> Missing{"Expected Absence?"}
    Missing -->|"Yes (e.g. User not found)"| Opt["Option<T>: Some(T) | None"]
    Missing -->|"No"| Recov{"Recoverable Failure?"}
    Recov -->|"Yes (e.g. DB timeout, bad JSON)"| Res["Result<T, E>: Ok(T) | Err(E)"]
    Recov -->|"No (Invariant violation / startup)"| Panic["panic! (Aborts task/thread)"]
```

- **`Option<T>`:** Nothing went wrong; the value simply might not exist (e.g., an optional query parameter `?cursor=...` or a cache miss).
- **`Result<T, E>`:** An operation failed and the caller must decide what to do (retry, return `400 Bad Request`, log and return `503`).
- **`panic!`:** A bug or impossible state at startup (e.g., binding a regex literal known at compile time). Never use `panic!` for user input or network errors.

> [!model]
> Think of `?` as an **automated early-exit turnstile**: if the value is `Ok(v)`, it hands you `v` and lets you keep walking down the happy path; if it is `Err(e)`, it immediately exits the function, converts `e` via `From` if needed, and hands `Err(e)` to the caller.

> [!pitfall]
> **Using `.unwrap()` in HTTP handlers.** Calling `payload.parse::<u64>().unwrap()` on user input panics the Tokio task if a client sends `"abc"`. Instead of returning `400 Bad Request`, the server drops the TCP connection or returns an empty `500`.

### Converting Between `Option` and `Result`

In backend handlers, you constantly need to turn a missing `Option<T>` into a `Result<T, AppError>`:
- `opt.ok_or(AppError::NotFound)` — eager error value (good for unit variants).
- `opt.ok_or_else(|| AppError::NotFoundId(id))` — lazy closure (avoids allocating `String` unless `None`).

---

## 2. Systematic Comparison Grids & Command Reference

### Error Handling Strategy Matrix

| Tool / Pattern | Best Used For | Preserves Typed Variants? | Boilerplate | Example |
| :--- | :--- | :--- | :--- | :--- |
| `Option<T>` | Optional values, cache misses | Yes (`Some`/`None`) | Minimal | `headers.get("x-request-id")` |
| `Result<T, AppError>` + `thiserror` | Libraries, domain logic, HTTP API error mapping | Yes (matchable enum) | Very low (`#[from]`) | `Err(AppError::NotFound)` |
| `anyhow::Result<T>` | Binaries, CLIs, scripts, top-level `main()` | No (type-erased `Error`) | Minimal | `.context("loading config")` |
| `.unwrap()` / `.expect()` | Unit tests, compile-time invariants | N/A (panics) | None | Tests & `Regex::new(...)` |

### Essential Combinators

| Method | Input | Output | Purpose |
| :--- | :--- | :--- | :--- |
| `?` | `Result<T, E1>` | `T` (or early `Err(E2)`) | Propagate error and convert via `From` |
| `.map_err(f)` | `Result<T, E1>` | `Result<T, E2>` | Transform error type manually |
| `.ok_or_else(f)` | `Option<T>` | `Result<T, E>` | Turn `None` into `Err(f())` lazily |
| `.unwrap_or_else(f)` | `Option<T>` / `Result` | `T` | Provide fallback value without panicking |

---

## 3. Production War Story Post-Mortem: The `.unwrap()` Crash Loop on Malformed JSON

### What Happened
A Rust webhook receiver parsed an optional `X-Timestamp` header using `.unwrap()` after `.to_str()` and `.parse::<i64>()`. When a third-party partner sent an empty `X-Timestamp: ` header during a deploy, every webhook delivery panicked the handler task, causing Kubernetes readiness probes to fail and triggering a crash-loop alert.

### Root Cause Analysis
1. **Shortcut in parsing:** The author wrote `headers.get("x-timestamp").unwrap().to_str().unwrap().parse::<i64>().unwrap()`.
2. **Panic instead of `400`:** Invalid external input triggered `panic!` instead of returning `Err(AppError::InvalidHeader)`.

### The Fix & Architectural Hardening
1. Replaced all `.unwrap()` calls with `?` and `.ok_or(AppError::MissingHeader("x-timestamp"))?`.
2. Enabled `#![deny(clippy::unwrap_used)]` in `src/main.rs` (allowed only in `#[cfg(test)]`).

> [!IMPORTANT]
> **Result:** Malformed partner payloads now cleanly return `400 Bad Request` with structured JSON error details, and CI blocks any PR introducing `.unwrap()` in non-test code.

---

## 4. Production Implementation: Structured Errors with `thiserror`

```rust
use std::num::ParseIntError;
use thiserror::Error;

#[derive(Debug, Error)]
enum AppError {
    #[error("missing required header: {0}")]
    MissingHeader(&'static str),

    #[error("invalid integer in header: {0}")]
    InvalidInt(#[from] ParseIntError),

    #[error("user {0} not found")]
    NotFound(u64),
}

impl AppError {
    fn status_code(&self) -> u16 {
        match self {
            AppError::MissingHeader(_) | AppError::InvalidInt(_) => 400,
            AppError::NotFound(_) => 404,
        }
    }
}

fn parse_user_id(header: Option<&str>) -> Result<u64, AppError> {
    let raw = header.ok_or(AppError::MissingHeader("x-user-id"))?;
    let id = raw.trim().parse::<u64>()?; // ParseIntError auto-converts via #[from]
    if id == 0 {
        return Err(AppError::NotFound(id));
    }
    Ok(id)
}

fn main() {
    for input in [Some("42"), Some("abc"), None] {
        match parse_user_id(input) {
            Ok(id) => println!("200 OK -> user {id}"),
            Err(e) => println!("{} -> {e}", e.status_code()),
        }
    }
}
```

---

## 5. Practical Hands-On Verification CLI Workflows

### 1. Ban `.unwrap()` in production code with Clippy
```bash
cargo clippy -- -D clippy::unwrap_used -D clippy::expect_used
```

### 2. Test both `Ok` and `Err` paths in `cargo test`
```rust
#[test]
fn rejects_non_numeric_user_id() {
    let err = parse_user_id(Some("abc")).unwrap_err();
    assert_eq!(err.status_code(), 400);
}
```

---

## 6. Common Mistakes & Troubleshooting

- **Using `anyhow::Result` in a reusable library crate:** Callers of your library cannot `match` on specific error variants if you erase them into `anyhow::Error`. Use `thiserror` in libraries and domain modules; use `anyhow` in binaries/CLIs.
- **Swallowing errors with `.ok()`:** `result.ok()` silently discards the `Err(e)` reason. Log it or propagate it instead.
- **Forgetting `?` only works when the enclosing function returns `Result` or `Option`:** You can make `fn main() -> anyhow::Result<()>` so `?` works in `main` too!

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise] Lab 1: Convert Panicking Header Parsing into `Result<T, AppError>`
> **Goal:** Replace `.unwrap()` calls with `?` and `.ok_or()`.
>
> **Input:**
> ```rust
> fn get_limit(raw: Option<&str>) -> u32 {
>     raw.unwrap().parse::<u32>().unwrap()
> }
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> ```rust
> fn get_limit(raw: Option<&str>) -> Result<u32, AppError> {
>     let s = raw.ok_or(AppError::MissingHeader("x-limit"))?;
>     let val = s.parse::<u32>()?;
>     Ok(val)
> }
> ```
> Using `ok_or` + `?` turns both `None` and `ParseIntError` into typed `AppError` values without panicking.
>
> </details>

### Spot the Bug Challenge

> [!exercise] Spot the Bug: Mixing `Option` and `Result` with `?`
> Why does this function fail to compile?
>
> ```rust
> fn load_port(env_val: Option<&str>) -> Result<u16, std::num::ParseIntError> {
>     let s = env_val?;
>     s.parse::<u16>()
> }
> ```
>
> <details>
> <summary>Show Diagnosis & Fix</summary>
>
> 1. **Bug:** `env_val` is `Option<&str>`, but the function returns `Result<u16, ParseIntError>`. You cannot use `?` on an `Option` inside a function returning `Result`.
> 2. **Fix:** Convert `Option` to `Result` first with `.ok_or(...)` or handle `None` via `.unwrap_or("8080")`.
>
> </details>

### What Breaks at 10x Scale? & Trace

Suppose a service uses `.unwrap()` on external webhook payloads:
1. **Poison Pill Crash:** One malformed request panics the handler; if retried by the queue/webhook sender, it repeatedly panics workers.
2. **Trace:** `Malformed Payload -> .unwrap() Panic -> Dropped Connection -> Upstream Retry Loop -> Worker Exhaustion`.

### Explain Out Loud in 60s (Active Recall)

1. **When should you choose `thiserror` vs `anyhow`?**
   <details>
   <summary>Model Answer</summary>

   Use `thiserror` when callers need to inspect or `match` on structured error variants (like mapping `NotFound` to HTTP 404 or `Conflict` to 409). Use `anyhow` in binary entrypoints, CLIs, or top-level scripts where you only need to attach context (`.context(...)`) and log/exit on failure.
   </details>

---

> [!cheatsheet] Errors with Result & Option — Master Cheat Sheet
> ### 1. Core Types
> - **`Option<T>`:** `Some(T)` | `None` (expected absence).
> - **`Result<T, E>`:** `Ok(T)` | `Err(E)` (recoverable failure).
> - **`?` Operator:** Unwraps `Ok`/`Some` or returns `Err`/`None` early (converting via `From`).
>
> ### 2. Production Error Checklist
> - [ ] Zero `.unwrap()` / `.expect()` on network, DB, or user-input paths
> - [ ] Enforce `-D clippy::unwrap_used` in CI
> - [ ] Model domain/HTTP errors with a `thiserror` enum and map to status codes at the boundary
> - [ ] Use `.ok_or_else(|| ...)` instead of `.ok_or(...)` when constructing errors allocates

---

## Interview questions

> [!interview]
> **How does Rust handle errors without exceptions or `null`?**  
> Rust uses algebraic types: `Option<T>` represents optional presence (`Some`/`None`), and `Result<T, E>` represents recoverable failure (`Ok`/`Err`). Because these are part of the function's return type, the compiler forces callers to handle or propagate them via `match` or `?`.

> [!interview]
> **What does the `?` operator do under the hood?**  
> When applied to a `Result<T, E1>` inside a function returning `Result<U, E2>`, `?` evaluates to `T` on `Ok(T)` or immediately returns `Err(From::from(e))` on `Err(e)`, automatically converting `E1` into `E2` if `From<E1>` is implemented.

> [!interview]
> **When is `panic!` appropriate in a Rust backend service?**  
> Only for unrecoverable programmer bugs or startup invariant failures (e.g., invalid static configuration at boot before serving traffic)—never for user input, missing records, or transient network/database errors.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Errors with Result & Option Quiz](/practice/quiz/backend-rust-errors-result-option/).

<details>
<summary><strong>1. Which type represents a value that may be absent without anything having failed?</strong></summary>

`Option<T>` (`Some(T)` or `None`).
</details>

<details>
<summary><strong>2. What does the <code>?</code> operator require of the enclosing function?</strong></summary>

The enclosing function must return a compatible `Result` or `Option` (or `ControlFlow` type).
</details>

<details>
<summary><strong>3. Why is <code>.unwrap()</code> dangerous in an HTTP route handler?</strong></summary>

If it encounters `None` or `Err`, it panics, aborting the task instead of returning a clean `4xx`/`5xx` HTTP response.
</details>

<details>
<summary><strong>4. What is the difference between <code>thiserror</code> and <code>anyhow</code>?</strong></summary>

`thiserror` derives `Error` and `From` on structured enums so callers can `match` variants; `anyhow` provides a type-erased `anyhow::Error` with `.context()` for applications and CLIs.
</details>

<details>
<summary><strong>5. Why prefer <code>.ok_or_else(|| ...)</code> over <code>.ok_or(...)</code> when the error contains a formatted <code>String</code>?</strong></summary>

`ok_or_else` evaluates the closure lazily only when the `Option` is `None`, avoiding unnecessary allocations on the happy path.
</details>

<details>
<summary><strong>6. What attribute in <code>thiserror</code> automatically generates a <code>From</code> implementation for `?` conversion?</strong></summary>

`#[from]` on an enum variant's inner error field.
</details>

---

## Further Reading & Sources

- [The Rust Book: Error Handling](https://doc.rust-lang.org/book/ch09-00-error-handling.html) - `panic!`, `Result`, `Option`, and `?`.
- [`thiserror` Crate Documentation](https://docs.rs/thiserror/latest/thiserror/) - Deriving `std::error::Error` for structured error enums.
- [`anyhow` Crate Documentation](https://docs.rs/anyhow/latest/anyhow/) - Ergonomic application-level error handling with context.

---

## Next

Previous: [Types, Enums and Pattern Matching](../02-types-enums-and-pattern-matching/README.md) · Next: [Traits and Generics](../04-traits-and-generics/README.md) · Track overview: [Track: Rust for Backend Engineers](../README.md)
