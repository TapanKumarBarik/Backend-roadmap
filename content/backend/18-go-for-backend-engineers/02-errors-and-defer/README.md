# Errors and defer

<!-- hero: hld -->
**Track 18: Go for Backend Engineers · Lesson 3 of 8** · Prerequisites: [Lesson 2: Types, Structs and Interfaces](../01-types-structs-and-interfaces/README.md)

> [!sixty]
> 1. **Errors are plain values, not hidden control flow.** Functions return `(T, error)` so failure paths are explicit at every call site—no invisible `try/except` stack unwinding.
> 2. **Wrap with `%w`, inspect with `errors.Is` and `errors.As`.** Wrapping adds context (`fmt.Errorf("load user %s: %w", id, err)`) without destroying the underlying error chain for callers.
> 3. **Never compare wrapped errors with `==`.** Use `errors.Is(err, ErrNotFound)` for sentinel errors and `errors.As(err, &target)` for structured error types.
> 4. **`defer` runs at function return in LIFO order, with arguments evaluated immediately.** Always check `if err != nil` *before* deferring `Close()`, and never defer resource cleanup inside a `for` loop.
> 5. **Reserve `panic` for unrecoverable programmer bugs.** Recover only at process/middleware boundaries (or inside spawned goroutines), and always convert recovered panics into structured errors/500s.

## Roadmap

In Python, an unhandled exception unwinds the call stack silently until a `try/except` block catches it—or crashes the request. In Go, failure is an ordinary return value that you handle, wrap, and propagate explicitly.

After this lecture you will be able to:
- Return, wrap, and inspect errors cleanly using `fmt.Errorf("%w", err)`, `errors.Is`, and `errors.As`.
- Choose between sentinel errors (`var ErrNotFound = errors.New(...)`) and custom error structs for domain logic.
- Use `defer` safely for deterministic resource cleanup (files, locks, DB rows, HTTP bodies) without leaking file descriptors in loops.
- Distinguish expected operational `error`s from `panic`/`recover` boundaries in HTTP middleware and background goroutines.

> [!key]
> Explicit `if err != nil` checks keep failure handling local and auditable, while `%w` + `errors.Is`/`errors.As` preserve machine-readable error causes across service layers.

---

## Why This Matters

In production backends, 80% of reliability bugs live in error paths: swallowed exceptions, leaked database connections when an early return skips `close()`, or retry loops that retry permanent `400` validation errors because the caller lost the original error type. Go's `(value, error)` + `defer` model makes resource lifetimes and failure branches visible right where you read the code.

---

## 1. Architectural Mental Model: Errors as Values

In Go, `error` is simply a built-in interface:

```go
type error interface {
	Error() string
}
```

When a repository wraps a database error and returns it to a service, which wraps it again for an HTTP handler, it builds a **linked chain of errors**:

```mermaid
flowchart LR
    H["HTTP Handler<br/>errors.Is(err, ErrNotFound) -> 404"] --> S["Service Layer<br/>fmt.Errorf('checkout %s: %w', id, err)"]
    S --> R["Repository<br/>fmt.Errorf('query user: %w', ErrNotFound)"]
    R --> D["Sentinel / Typed Error<br/>ErrNotFound"]
```

> [!model]
> Think of **`%w` error wrapping** like **putting a shipping label on a sealed box**: each layer adds its own context ("checkout failed" -> "query user failed"), while `errors.Is` and `errors.As` X-ray through all the labels to inspect the original box inside.

> [!pitfall]
> **Using `%v` instead of `%w` breaks error matching.** `fmt.Errorf("db failed: %v", err)` flattens the error into a plain string and severs the chain, causing `errors.Is(err, sql.ErrNoRows)` to return `false`. Use `%w` when callers should be able to inspect the cause, and `%v` only when intentionally hiding internal implementation details at a public boundary.

### Error Inspection: `==` vs. `errors.Is` vs. `errors.As`

| Mechanism | When to Use | Handles Wrapped Chains? | Example |
| :--- | :--- | :--- | :--- |
| `err == ErrNotFound` | Almost never (breaks if wrapped) | **No** | Fragile if any layer adds context |
| `errors.Is(err, ErrNotFound)` | Checking for a specific sentinel error | **Yes** | Mapping `ErrNotFound` -> HTTP `404` |
| `errors.As(err, &apiErr)` | Extracting fields from a custom error struct | **Yes** | Reading `RetryAfter` or `Code` from `*RateLimitError` |

---

## 2. Wrapping and Checking Errors in Practice

```go
package store

import (
	"errors"
	"fmt"
)

var ErrNotFound = errors.New("record not found")

type ValidationError struct {
	Field string
	Msg   string
}

func (e *ValidationError) Error() string {
	return fmt.Sprintf("invalid %s: %s", e.Field, e.Msg)
}

func GetOrder(id string) error {
	if id == "" {
		return fmt.Errorf("get order: %w", &ValidationError{Field: "id", Msg: "required"})
	}
	return fmt.Errorf("get order %q: %w", id, ErrNotFound)
}
```

In the caller (e.g. an HTTP handler):

```go
err := store.GetOrder(id)
var valErr *store.ValidationError
switch {
case errors.As(err, &valErr):
	// Return 400 Bad Request with valErr.Field and valErr.Msg
case errors.Is(err, store.ErrNotFound):
	// Return 404 Not Found
case err != nil:
	// Log internal error and return 500 Internal Server Error
}
```

---

## 3. `defer`, Resource Cleanup, and `panic`/`recover`

A `defer` statement schedules a function call to run **when the surrounding function returns** (whether normally or via a `panic`). Multiple `defer`s execute in **LIFO (last-in, first-out)** order, and **arguments to the deferred call are evaluated immediately** when `defer` executes—not when the function exits.

### Spot the Bug: `defer` Inside a Loop & Ignored `Close` Errors

```go
// BUG: Every iteration stacks another open file until the entire function returns!
func processFilesBroken(paths []string) error {
	for _, p := range paths {
		f, err := os.Open(p)
		if err != nil {
			return err
		}
		defer f.Close() // Leaks file descriptors if len(paths) == 10,000!
	}
	return nil
}

// FIX: Extract a helper function so defer runs at the end of EACH iteration.
func processFile(p string) error {
	f, err := os.Open(p)
	if err != nil {
		return err
	}
	defer f.Close()
	// read and process f...
	return nil
}
```

### `panic` and `recover` Rules

- **Normal failures = `error`:** Network timeouts, invalid JSON, missing rows, and permission denials are *always* returned as `error`.
- **`panic` = unrecoverable bug or startup invariant:** Impossible nil pointers, out-of-bounds slices, or missing required boot configuration in `main()`.
- **`recover()` = boundary safety net:** Only useful inside a `defer` in the **same goroutine** (such as HTTP recovery middleware). An unrecovered panic in a child goroutine crashes the **entire Go process**, even if the main goroutine has a `recover()`.

---

> [!cheatsheet] Errors & defer — Master Cheat Sheet
> ### 1. Error Handling Patterns
> - **Return `(T, error)`** for all expected failures; check `if err != nil` immediately.
> - **Wrap with `%w`:** `fmt.Errorf("action %s: %w", id, err)` adds context while preserving the chain.
> - **Match with `errors.Is` / `errors.As`:** Never use `==` on potentially wrapped errors.
>
> ### 2. `defer` & `panic` Checklist
> - [ ] Check `if err != nil` *before* calling `defer resp.Body.Close()` or `defer f.Close()`
> - [ ] Never place `defer` inside an unbounded `for` loop—extract a per-item helper function
> - [ ] Remember `defer` runs in LIFO order and evaluates arguments at `defer`-time
> - [ ] Wrap HTTP handlers and spawned goroutines with `defer recover()` middleware so a single panic cannot crash the process

---

## Interview questions

> [!interview]
> **What is the difference between `errors.Is` and `errors.As`, and why should you avoid `err == ErrNotFound`?**  
> `err == ErrNotFound` only checks the outermost error value and fails if any intermediate layer wrapped it with `fmt.Errorf("...: %w", err)`. `errors.Is(err, ErrNotFound)` walks the entire wrapped error chain looking for a matching sentinel value. `errors.As(err, &target)` walks the chain looking for an error assignable to a specific concrete type (like `*ValidationError`) so you can inspect its fields.

> [!interview]
> **Why is `defer f.Close()` inside a `for` loop dangerous in Go, and how do you fix it?**  
> `defer` schedules execution until the *enclosing function* returns, not the end of the loop block. Processing 10,000 files in one loop holds all 10,000 file descriptors open simultaneously until the function exits, risking `too many open files` (`EMFILE`). Moving the per-item work into a helper function ensures each `defer f.Close()` runs at the end of every iteration.

> [!interview]
> **If you spawn a goroutine from an HTTP handler that has panic-recovery middleware, what happens if the child goroutine panics?**  
> The HTTP middleware's `recover()` only catches panics on the *handler's* goroutine. A panic in an unrecovered child goroutine unwinds that goroutine's stack and crashes the entire Go process. Every spawned goroutine must have its own `defer recover()` if it could panic.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Errors and defer Quiz](/practice/quiz/backend-go-errors-and-defer/).

<details>
<summary><strong>1. Why should you wrap errors with <code>%w</code> instead of <code>%v</code> in <code>fmt.Errorf</code>?</strong></summary>

`%w` preserves the underlying error in a linked chain so callers can match it with `errors.Is` and `errors.As`. `%v` converts it to a plain string and breaks the chain.
</details>

<details>
<summary><strong>2. In what order do multiple <code>defer</code> statements in the same function execute?</strong></summary>

LIFO (Last-In, First-Out)—the most recently deferred call runs first when the surrounding function returns.
</details>

<details>
<summary><strong>3. When are the arguments to a <code>defer</code>red function evaluated?</strong></summary>

Immediately when the `defer` statement is executed, not when the surrounding function returns.
</details>

<details>
<summary><strong>4. Why must you check <code>if err != nil</code> before calling <code>defer resp.Body.Close()</code>?</strong></summary>

If `http.Get` or `client.Do` returns an error, `resp` may be `nil`, so deferring `resp.Body.Close()` before checking `err` can cause a `nil` pointer dereference panic.
</details>

<details>
<summary><strong>5. When is <code>errors.As</code> preferred over <code>errors.Is</code>?</strong></summary>

When you need to match an error by its concrete type and read structured fields from it (e.g., HTTP status code, field name, or retry-after duration) rather than comparing against a single sentinel value.
</details>

<details>
<summary><strong>6. Does a <code>recover()</code> in the main goroutine catch a <code>panic</code> inside a child goroutine?</strong></summary>

No. `recover()` only catches panics on the same goroutine. An unrecovered panic in any goroutine terminates the entire program.
</details>

---

## Further Reading & Sources

- [Go Blog: Working with Errors in Go 1.13](https://go.dev/blog/go1.13-errors)
- [Go Blog: Defer, Panic, and Recover](https://go.dev/blog/defer-panic-and-recover)
- [Standard Library `errors` package](https://pkg.go.dev/errors)

---

## Next

Next: [Goroutines and Channels](../03-goroutines-and-channels/README.md) · Track overview: [Track: Go for Backend Engineers](../README.md)
