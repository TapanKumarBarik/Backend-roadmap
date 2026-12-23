# Testing, Profiling and Tooling

<!-- hero: hld -->
**Track 18: Go for Backend Engineers · Lesson 7 of 8** · Prerequisites: [Lesson 6: Building an HTTP Service](../05-building-an-http-service/README.md)

> [!sixty]
> 1. **Table-driven tests with `t.Run` are Go's idiomatic test style.** Put test cases in a slice of structs and run each case as a subtest so failures pinpoint the exact case name.
> 2. **Test HTTP handlers in memory with `net/http/httptest`.** `httptest.NewRecorder()` tests handlers without opening a TCP port, while `httptest.NewServer()` spins up a real local server for client tests.
> 3. **Benchmarks (`testing.B`) measure both latency and heap allocations.** Run `go test -bench=. -benchmem` to spot accidental per-request allocations (`allocs/op`) before they trigger GC pressure.
> 4. **`pprof` reveals CPU, heap, and goroutine leaks in production.** Import `_ "net/http/pprof"` on an internal admin port (never public!) and inspect profiles with `go tool pprof`.
> 5. **Enforce quality with `gofmt`, `go vet`, `go test -race`, and `golangci-lint`.** Go's built-in tooling catches formatting drift, static bugs, and data races in one fast CI step.

## Roadmap

In Python, testing and profiling mean assembling `pytest`, `unittest.mock`, `pytest-cov`, `cProfile`, `black`, and `ruff`. In Go, testing, HTTP recording, benchmarking, race detection, and CPU/heap profiling are all built straight into the `go` toolchain and standard library.

After this lecture you will be able to:
- Write clean table-driven unit tests using `t.Run`, `t.Helper()`, and `t.Cleanup()`.
- Test `net/http` handlers and middleware directly using `httptest.NewRecorder` and `httptest.NewServer`.
- Write `Benchmark*` functions with `b.ResetTimer()` and interpret `ns/op`, `B/op`, and `allocs/op` via `go test -bench=. -benchmem`.
- Capture and analyze CPU, heap, and goroutine profiles using `net/http/pprof` and `go tool pprof` without exposing debug endpoints publicly.

> [!key]
> Go's standard toolchain turns testing, race detection, allocation benchmarking, and live production profiling into routine, zero-dependency commands.

---

## Why This Matters

Performance regressions and goroutine leaks rarely show up in a 1-request manual `curl` test. A handler that allocates 50 KB of temporary strings per request or leaks one goroutine per timeout looks fine locally, then triggers GC thrashing or OOM kills at 2,000 RPS. Knowing how to write table-driven `httptest` suites, check `allocs/op`, and pull a `goroutine` or `heap` profile with `pprof` lets you diagnose production bottlenecks in minutes.

---

## 1. Architectural Mental Model: Built-In Test, Bench & Profile Pipeline

```mermaid
flowchart LR
    Code["*_test.go"] -->|go test -race -cover| Unit["Table-Driven Tests + httptest"]
    Code -->|go test -bench=. -benchmem| Bench["ns/op, B/op, allocs/op"]
    Prod["Running Binary (internal :6060)"] -->|go tool pprof| Prof["CPU / Heap / Goroutine Flamegraph"]
```

> [!model]
> Think of **`httptest.NewRecorder`** as a **dry-docked test bench** (wires your handler directly to a fake `ResponseWriter` in microseconds), **`testing.B`** as a **wind tunnel** measuring nanoseconds and heap allocations per call, and **`pprof`** as an **in-flight MRI** of your live service's CPU, heap, and goroutines.

> [!pitfall]
> **Exposing `net/http/pprof` on your public API port (`:8080`).**
> Importing `_ "net/http/pprof"` automatically registers `/debug/pprof/` on `http.DefaultServeMux`. If you pass `nil` (DefaultServeMux) to your public server, anyone on the internet can dump your heap, goroutine stacks, and CPU profiles! Always bind `pprof` to a separate internal `localhost:6060` mux or protect it behind internal auth/network rules.

---

## 2. Table-Driven Tests & `httptest`

```go
// handler_test.go
package handler

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestGetOrderHandler(t *testing.T) {
	t.Parallel()

	cases := []struct {
		name       string
		path       string
		wantStatus int
		wantBody   string
	}{
		{name: "valid id", path: "/v1/orders/ord_1", wantStatus: http.StatusOK, wantBody: `"order_id":"ord_1"`},
		{name: "missing id", path: "/v1/orders/", wantStatus: http.StatusNotFound, wantBody: "404"},
	}

	mux := NewMux() // returns http.Handler with routes registered

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			req := httptest.NewRequest(http.MethodGet, tc.path, nil)
			rec := httptest.NewRecorder()

			mux.ServeHTTP(rec, req)

			if rec.Code != tc.wantStatus {
				t.Fatalf("status = %d, want %d", rec.Code, tc.wantStatus)
			}
			if !strings.Contains(rec.Body.String(), tc.wantBody) {
				t.Errorf("body = %q, want substring %q", rec.Body.String(), tc.wantBody)
			}
		})
	}
}
```

### Helper Tips
- **`t.Helper()`:** Mark test assertion helpers with `t.Helper()` so failure line numbers point to the caller's test case, not inside the helper.
- **`t.Cleanup(fn)`:** Registers teardown logic (closing DBs/temp servers) that runs reliably even if `t.Fatal` aborts the test early.

---

## 3. Benchmarks & `pprof` Profiling

```go
func BenchmarkBuildKey(b *testing.B) {
	b.ReportAllocs()
	for i := 0; i < b.N; i++ {
		_ = buildCacheKey("tenant_42", "ord_991")
	}
}
```

### Essential Testing, Profiling & Linting Commands

| Command | Purpose |
| :--- | :--- |
| `go test -race -cover ./...` | Run all tests with data-race detection and coverage summary |
| `go test -run TestGetOrder/valid_id ./...` | Run a single subtest by regex |
| `go test -bench=. -benchmem ./...` | Run benchmarks and print `ns/op`, `B/op`, and `allocs/op` |
| `go tool pprof -http=:8081 http://127.0.0.1:6060/debug/pprof/heap` | Open interactive heap allocation flamegraph in browser |
| `curl -s http://127.0.0.1:6060/debug/pprof/goroutine?debug=1` | Snapshot all live goroutine stacks to find leaks |
| `go vet ./...` | Run built-in static analyzer |
| `golangci-lint run` | Run community meta-linter (`errcheck`, `staticcheck`, `ineffassign`, etc.) |

---

> [!cheatsheet] Testing, Profiling & Tooling — Master Cheat Sheet
> ### 1. Testing & Benchmarking
> - **Table-driven:** `cases := []struct{...}{...}` + `t.Run(tc.name, ...)` + `t.Helper()`.
> - **HTTP tests:** `httptest.NewRequest` + `httptest.NewRecorder` for handlers; `httptest.NewServer` for HTTP clients.
> - **Benchmarks:** `go test -bench=. -benchmem` tracks `ns/op`, `B/op`, and `allocs/op`.
>
> ### 2. Quality & Profiling Checklist
> - [ ] Run `go test -race ./...` before every merge
> - [ ] Bind `net/http/pprof` only on an internal `127.0.0.1:6060` listener (never on public `:8080`)
> - [ ] Check `/debug/pprof/goroutine?debug=1` whenever memory grows steadily over time
> - [ ] Run `gofmt -w .`, `go vet ./...`, and `golangci-lint run` in CI

---

## Interview questions

> [!interview]
> **Why are table-driven tests with `t.Run` preferred in Go?**  
> Table-driven tests separate test data (inputs and expected outputs) from test execution logic, eliminating duplicated boilerplate. Using `t.Run(tc.name, ...)` gives each row an isolated subtest name, clear failure attribution, and the ability to run a single case with `go test -run TestName/case_name`.

> [!interview]
> **How do you test an HTTP handler vs. an HTTP client in Go without hitting the real network?**  
> For testing a server handler, use `httptest.NewRequest` and `httptest.NewRecorder` to invoke `handler.ServeHTTP(rec, req)` directly in memory with zero TCP overhead. For testing an HTTP client (timeouts, retries, headers), spin up `httptest.NewServer(handler)` which binds to an ephemeral `127.0.0.1:<port>` loopback socket and clean it up with `defer srv.Close()`.

> [!interview]
> **If a Go microservice's RSS memory grows steadily in production, how do you diagnose whether it is a heap leak or a goroutine leak?**  
> Query `pprof` on the internal admin port: inspect `/debug/pprof/goroutine?debug=1` (or `go tool pprof .../goroutine`) to see if thousands of goroutines are parked on the same channel or mutex, and inspect `/debug/pprof/heap` (`inuse_space` vs `alloc_space`) to see which function holds live heap references.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Testing, Profiling and Tooling Quiz](/practice/quiz/backend-go-testing-profiling-tooling/).

<details>
<summary><strong>1. What is the difference between <code>httptest.NewRecorder()</code> and <code>httptest.NewServer()</code>?</strong></summary>

`NewRecorder()` captures a handler's response in memory without opening any network socket (ideal for testing handlers/middleware). `NewServer()` starts a real local HTTP server on `127.0.0.1` (ideal for testing HTTP clients).
</details>

<details>
<summary><strong>2. What does calling <code>t.Helper()</code> inside a test utility function do?</strong></summary>

It marks the function as a test helper so when `t.Fatal` or `t.Error` fails inside it, Go reports the caller's line number instead of the helper's internal line.
</details>

<details>
<summary><strong>3. What extra metrics does <code>-benchmem</code> add to <code>go test -bench=.</code>?</strong></summary>

`B/op` (bytes allocated per operation) and `allocs/op` (number of heap allocations per operation).
</details>

<details>
<summary><strong>4. Why should you never bind <code>net/http/pprof</code> routes on your public-facing port?</strong></summary>

`pprof` endpoints expose live memory contents, goroutine stack traces, and allow triggering expensive 30-second CPU profiles (a denial-of-service vector). Always bind `pprof` to an internal/localhost port.
</details>

<details>
<summary><strong>5. What is the difference between <code>t.Error</code> and <code>t.Fatal</code>?</strong></summary>

`t.Error` marks the test failed and continues executing the rest of the test function; `t.Fatal` marks it failed and immediately aborts the current test/subtest goroutine.
</details>

<details>
<summary><strong>6. What does <code>b.ResetTimer()</code> do in a <code>testing.B</code> benchmark?</strong></summary>

It resets the elapsed benchmark timer and allocation counters after expensive one-time setup so setup cost is excluded from the measured per-operation average.
</details>

---

## Further Reading & Sources

- [Standard Library `testing` package](https://pkg.go.dev/testing)
- [Standard Library `net/http/httptest` package](https://pkg.go.dev/net/http/httptest)
- [Go Diagnostics & `pprof` Guide](https://go.dev/doc/diagnostics)

---

## Next

Next: [Capstone: A Small API in Go](../07-capstone-a-small-api-in-go/README.md) · Track overview: [Track: Go for Backend Engineers](../README.md)
