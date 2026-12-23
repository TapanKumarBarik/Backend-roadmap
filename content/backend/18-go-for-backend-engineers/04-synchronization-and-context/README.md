# Synchronization and Context

<!-- hero: hld -->
**Track 18: Go for Backend Engineers · Lesson 5 of 8** · Prerequisites: [Lesson 4: Goroutines and Channels](../03-goroutines-and-channels/README.md)

> [!sixty]
> 1. **Protect shared mutable state with `sync.Mutex` or `sync.RWMutex`.** Concurrent map reads/writes without synchronization cause a fatal runtime crash (`fatal error: concurrent map read and map write`), not just a silent bug.
> 2. **Call `wg.Add(1)` *before* launching `go func()`.** Calling `wg.Add(1)` inside the goroutine races with `wg.Wait()` and can return prematurely before workers even start.
> 3. **Pass `context.Context` as the first parameter of every I/O function.** Context propagates deadlines, client disconnects, and cancellation signals across the entire call tree (HTTP -> service -> DB/RPC).
> 4. **Always `defer cancel()` after `context.WithTimeout` or `WithCancel`.** Forgetting `cancel()` leaks internal timer and parent-child tree references until the deadline expires.
> 5. **Run `go test -race ./...` in CI on every commit.** Go's race detector instruments memory accesses at runtime and catches unsynchronized concurrent reads/writes immediately.

## Roadmap

Channels are great for passing ownership of data and building pipelines, but shared caches, counters, and request-scoped timeouts rely on `sync` primitives and `context.Context`.

After this lecture you will be able to:
- Protect shared state with `sync.Mutex`, `sync.RWMutex`, `sync.Once`, and `sync/atomic`, and coordinate goroutine lifecycles with `sync.WaitGroup` and `errgroup.Group`.
- Propagate deadlines and cancellation cleanly across HTTP handlers, database queries, and downstream RPCs using `context.Context`.
- Avoid common concurrency bugs: calling `wg.Add` inside goroutines, copying a `sync.Mutex`, and leaking `context.WithTimeout` timers.
- Detect and fix data races using `go test -race ./...`.

> [!key]
> Use channels for orchestration and pipelines, `sync.Mutex`/`atomic` for protecting shared in-memory state, and `context.Context` for propagating cancellation and deadlines across every I/O boundary.

---

## Why This Matters

A Go backend handling 1,000 concurrent requests shares in-memory caches, rate limiters, metrics, and connection pools across goroutines. Without proper synchronization, concurrent map writes crash the entire process. And without `context.Context` propagation, when an impatient mobile client disconnects after 1 second, your server keeps running a 15-second SQL query and three downstream HTTP calls for a response nobody will ever read.

---

## 1. Architectural Mental Model: Shared State & Cancellation Trees

`context.Context` forms an **immutable parent-child tree**. When a parent context cancels (e.g., the HTTP client disconnects or a 2-second deadline expires), *every* derived child context cancels instantaneously:

```mermaid
flowchart TD
    BG["context.Background()"] --> Req["r.Context() (HTTP Request)"]
    Req -->|WithTimeout 2s| Svc["Service Call Context"]
    Svc -->|Derived| DB["PostgreSQL QueryContext"]
    Svc -->|Derived| RPC["Payment HTTP NewRequestWithContext"]
```

> [!model]
> Think of **`sync.Mutex`** as a **single-occupancy restroom key** (one goroutine holds the key while mutating state, `defer mu.Unlock()` returns it), and **`context.Context`** as a **building-wide fire alarm**—when the main request pulls the alarm, every downstream DB query and RPC hears `<-ctx.Done()` and aborts cleanly.

> [!pitfall]
> **Three classic `sync` and `context` bugs:**
> 1. **Concurrent map access:** Go maps are *not* concurrency-safe; even one writer + one reader crashes the runtime. Guard with `sync.RWMutex` (or `sync.Map` for append-mostly caches).
> 2. **Calling `wg.Add(1)` inside the goroutine:** `wg.Wait()` may execute before the new goroutine runs `wg.Add(1)`, returning early! Always call `wg.Add(1)` in the parent goroutine *before* `go func()`.
> 3. **Abusing `context.WithValue`:** Never pass required dependencies (loggers, DB pools, config) via `ctx.Value`; pass them as explicit struct fields or function parameters. Reserve `WithValue` strictly for request-scoped cross-cutting metadata like `request_id` or `trace_id`, using unexported key types to prevent collisions.

### Synchronization Primitives Compared

| Primitive | Best Use Case | Key Rule |
| :--- | :--- | :--- |
| **`sync.Mutex`** | Protecting a struct's fields or map during reads and writes | Keep critical section tiny; never do network I/O while holding a lock |
| **`sync.RWMutex`** | Read-heavy caches (many concurrent readers, rare writers) | Never call `RLock()` recursively if a writer might be waiting (deadlocks) |
| **`sync.WaitGroup`** | Waiting for N goroutines to finish | `wg.Add(1)` *before* `go`, `defer wg.Done()` as first line inside goroutine |
| **`sync.Once`** | Thread-safe lazy one-time initialization | Guarantees init runs once even under 1,000 concurrent callers |
| **`sync/atomic`** | Lock-free counters, flags (`atomic.Int64`, `atomic.Bool`) | Faster than `Mutex` for single-variable counters |
| **`errgroup.Group`** | Fan-out tasks that return `error` and share a cancellable `ctx` | First non-nil error cancels the group's `ctx` automatically |

---

## 2. Safe Shared Cache + `context.WithTimeout` Example

```go
package cache

import (
	"context"
	"fmt"
	"sync"
	"time"
)

type Store struct {
	mu    sync.RWMutex
	items map[string]string
}

func NewStore() *Store {
	return &Store{items: make(map[string]string)}
}

func (s *Store) Get(key string) (string, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	v, ok := s.items[key]
	return v, ok
}

func (s *Store) Set(key, val string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.items[key] = val
}

func FetchWithDeadline(parent context.Context, fetch func(context.Context) (string, error)) (string, error) {
	ctx, cancel := context.WithTimeout(parent, 500*time.Millisecond)
	defer cancel() // Always release timer resources even if fetch finishes in 5ms

	res, err := fetch(ctx)
	if err != nil {
		return "", fmt.Errorf("fetch with deadline: %w", err)
	}
	return res, nil
}
```

### Checking for Races with `-race`

Always run tests with the Go race detector enabled:

```bash
go test -race ./...
```

When two goroutines access the same memory location concurrently and at least one is a write without synchronization, `-race` prints the exact goroutine stack traces of both the write and the conflicting read/write.

---

> [!cheatsheet] Synchronization & Context — Master Cheat Sheet
> ### 1. `sync` & `context` Core Rules
> - **Locks:** Guard shared maps/structs with `sync.Mutex` or `sync.RWMutex`; always `defer mu.Unlock()`.
> - **WaitGroup:** `wg.Add(1)` *before* `go func()`, `defer wg.Done()` *inside* `go func()`.
> - **Context:** First parameter `(ctx context.Context, ...)`; never store `ctx` inside a struct.
> - **Cancel:** Always `defer cancel()` right after `context.WithTimeout` / `WithCancel`.
>
> ### 2. Concurrency Safety Checklist
> - [ ] Run `go test -race ./...` in local checks and CI
> - [ ] Never copy a struct containing a `sync.Mutex` or `sync.WaitGroup` (use pointer receivers)
> - [ ] Never hold a `Mutex` across slow network calls or blocking channel operations
> - [ ] Use unexported struct key types (`type ctxKey struct{}`) for `context.WithValue`

---

## Interview questions

> [!interview]
> **Why do you need `defer cancel()` right after `ctx, cancel := context.WithTimeout(parent, 2*time.Second)` if the context will expire in 2 seconds anyway?**  
> Calling `WithTimeout` attaches a child context to `parent` and registers an internal timer in the Go runtime. If the operation finishes in 10 ms and you don't call `cancel()`, the parent context holds a reference to that child context and its timer remains active for the full 2 seconds, leaking memory until the deadline passes.

> [!interview]
> **What is a data race in Go, and how do you find it? Does `sync.Mutex` prevent logical deadlocks?**  
> A data race occurs when two or more goroutines access the same memory location concurrently, at least one access is a write, and there is no synchronization. You detect them with `go test -race ./...` (or `go run -race`). `sync.Mutex` prevents data races, not deadlocks—acquiring locks in inconsistent orders or holding a lock while calling a function that acquires the same lock will still deadlock.

> [!interview]
> **Why does the Go documentation say not to store `context.Context` inside a struct?**  
> A `context.Context` is scoped to a single request or operation's lifetime and cancellation tree, not an object's lifetime. Passing `ctx` explicitly as the first parameter of each method makes cancellation flow obvious, allows each call to derive tighter timeouts, and avoids accidental reuse of an already-canceled context.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Synchronization and Context Quiz](/practice/quiz/backend-go-synchronization-and-context/).

<details>
<summary><strong>1. What happens if two goroutines concurrently read and write to a plain Go <code>map</code> without a lock?</strong></summary>

The Go runtime detects concurrent map access and immediately crashes the entire process with `fatal error: concurrent map read and map write` (even `recover()` cannot catch this).
</details>

<details>
<summary><strong>2. Where must <code>wg.Add(1)</code> be called relative to <code>go func()</code>?</strong></summary>

*Before* the `go` statement in the parent goroutine. Calling `wg.Add(1)` inside the spawned goroutine races with `wg.Wait()`.
</details>

<details>
<summary><strong>3. What is the difference between <code>sync.Mutex</code> and <code>sync.RWMutex</code>?</strong></summary>

`sync.Mutex` allows only one goroutine at a time for any access. `sync.RWMutex` allows multiple concurrent readers (`RLock`) simultaneously while giving writers (`Lock`) exclusive access.
</details>

<details>
<summary><strong>4. If a parent <code>context.Context</code> is canceled, what happens to child contexts created from it with <code>WithTimeout</code> or <code>WithCancel</code>?</strong></summary>

Cancellation propagates downward immediately: every child context's `Done()` channel is closed at the same time. (Canceling a child does *not* cancel the parent.)
</details>

<details>
<summary><strong>5. Why should you use an unexported key type (<code>type ctxKey struct{}</code>) instead of a string like <code>"userID"</code> in <code>context.WithValue</code>?</strong></summary>

String keys can collide across different packages using the same key name. An unexported struct type guarantees key uniqueness within your package.
</details>

<details>
<summary><strong>6. Which command runs your Go test suite with the runtime data race detector enabled?</strong></summary>

`go test -race ./...`
</details>

---

## Further Reading & Sources

- [Standard Library `sync` package](https://pkg.go.dev/sync)
- [Standard Library `context` package](https://pkg.go.dev/context)
- [Go Blog: Introducing the Go Race Detector](https://go.dev/blog/race-detector)

---

## Next

Next: [Building an HTTP Service](../05-building-an-http-service/README.md) · Track overview: [Track: Go for Backend Engineers](../README.md)
