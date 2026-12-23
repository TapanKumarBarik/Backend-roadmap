# Capstone: A Small API in Go

<!-- hero: hld -->
**Track 18: Go for Backend Engineers · Lesson 8 of 8** · Prerequisites: [Lesson 7: Testing, Profiling and Tooling](../06-testing-profiling-and-tooling/README.md)

> [!sixty]
> 1. **Separate `cmd/api` wiring from `internal/` domain packages.** `main.go` loads config, wires concrete stores into handlers, starts `http.Server`, and handles `SIGTERM`—leaving handlers cleanly testable.
> 2. **Inject dependencies via small consumer-side interfaces.** A `BookmarkStore` interface in `internal/handler` lets tests pass an in-memory `sync.RWMutex` store and production pass PostgreSQL without changing handler code.
> 3. **Compose cross-cutting behavior with standard middleware.** Wrap the `http.ServeMux` in panic recovery, structured `log/slog` logging, and request timeouts.
> 4. **Verify concurrency and HTTP behavior together with `httptest` + `-race`.** Running integration tests against the assembled handler with `-race` proves thread safety under parallel requests.
> 5. **Go shines on cold start, binary size, and multi-core throughput.** Compared to Python/FastAPI, the same API compiles to one ~10–15 MB static binary with ~5 ms startup and no GIL.

## Roadmap

Every concept in this track—types, interfaces, error wrapping, `defer`, mutexes, `context`, `net/http` timeouts, and `httptest`—comes together when you build a complete, production-ready HTTP API.

After this lecture you will be able to:
- Structure a clean Go API service (`cmd/api/main.go` + `internal/store` + `internal/handler` + `internal/middleware`).
- Implement a concurrency-safe bookmark API (`POST /v1/bookmarks`, `GET /v1/bookmarks/{id}`) with proper JSON validation, error mapping, and `http.Server` timeouts.
- Write end-to-end `httptest` integration tests and verify them with `go test -race ./...`.
- Compare the finished Go service side-by-side with an equivalent Python/FastAPI service across packaging, concurrency, memory, and operational trade-offs.

> [!key]
> A production Go API does not require a heavy web framework: `cmd/` + `internal/` boundaries, small interfaces, `sync.RWMutex`, `net/http`, `log/slog`, and `httptest` give you a fast, type-safe, zero-dependency service.

---

## Why This Matters

Framework-heavy tutorials often hide how HTTP servers, dependency injection, concurrency safety, and graceful shutdown actually work. Building a complete small API from scratch using only the Go standard library gives you a reusable blueprint you can scale to real PostgreSQL/Redis microservices without magic.

---

## 1. Architectural Mental Model: Clean Package Layout

```mermaid
flowchart LR
    Main["cmd/api/main.go<br/>(Config, Wiring, Shutdown)"] --> MW["Middleware<br/>(Recover + Slog)"]
    MW --> Handler["internal/handler<br/>(ServeMux + JSON + Validation)"]
    Handler -->|BookmarkStore interface| Store["internal/store<br/>(sync.RWMutex Map / Postgres)"]
```

> [!model]
> Think of `cmd/api/main.go` as the **assembly floor** that plugs concrete parts (`*store.MemoryStore`) into sockets (`handler.BookmarkStore` interface), while `internal/` holds the **modular components** that never import `main`.

> [!pitfall]
> **Coupling handlers directly to a concrete database or global singleton.**
> If your HTTP handler imports a global `db` variable directly, you cannot run fast parallel unit tests without a live database. Define a small interface in `internal/handler`, accept it in `NewHandler(store BookmarkStore)`, and wire the concrete store in `cmd/api/main.go`.

---

## 2. Implementing the Bookmark API

### `internal/store/memory.go` (Thread-Safe Store)

```go
package store

import (
	"context"
	"errors"
	"sync"
	"time"
)

var ErrNotFound = errors.New("bookmark not found")

type Bookmark struct {
	ID        string    `json:"id"`
	URL       string    `json:"url"`
	Title     string    `json:"title"`
	CreatedAt time.Time `json:"created_at"`
}

type MemoryStore struct {
	mu    sync.RWMutex
	items map[string]Bookmark
}

func NewMemoryStore() *MemoryStore {
	return &MemoryStore{items: make(map[string]Bookmark)}
}

func (s *MemoryStore) Save(ctx context.Context, b Bookmark) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.items[b.ID] = b
	return nil
}

func (s *MemoryStore) Get(ctx context.Context, id string) (Bookmark, error) {
	if err := ctx.Err(); err != nil {
		return Bookmark{}, err
	}
	s.mu.RLock()
	defer s.mu.RUnlock()
	b, ok := s.items[id]
	if !ok {
		return Bookmark{}, ErrNotFound
	}
	return b, nil
}
```

### `internal/handler/bookmarks.go` (Handlers + Consumer Interface)

```go
package handler

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"time"

	"github.com/acme/bookmarks/internal/store"
)

type BookmarkStore interface {
	Save(ctx context.Context, b store.Bookmark) error
	Get(ctx context.Context, id string) (store.Bookmark, error)
}

type BookmarkHandler struct {
	store BookmarkStore
}

func NewBookmarkHandler(s BookmarkStore) *BookmarkHandler {
	return &BookmarkHandler{store: s}
}

func (h *BookmarkHandler) Register(mux *http.ServeMux) {
	mux.HandleFunc("POST /v1/bookmarks", h.create)
	mux.HandleFunc("GET /v1/bookmarks/{id}", h.getByID)
}

type createReq struct {
	ID    string `json:"id"`
	URL   string `json:"url"`
	Title string `json:"title"`
}

func (h *BookmarkHandler) create(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 64<<10) // 64 KB cap
	var req createReq
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json payload"})
		return
	}
	parsed, err := url.ParseRequestURI(req.URL)
	if req.ID == "" || err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "valid id and http/https url required"})
		return
	}

	b := store.Bookmark{ID: req.ID, URL: req.URL, Title: req.Title, CreatedAt: time.Now().UTC()}
	if err := h.store.Save(r.Context(), b); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to save bookmark"})
		return
	}
	writeJSON(w, http.StatusCreated, b)
}

func (h *BookmarkHandler) getByID(w http.ResponseWriter, r *http.Request) {
	b, err := h.store.Get(r.Context(), r.PathValue("id"))
	if errors.Is(err, store.ErrNotFound) {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "bookmark not found"})
		return
	}
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "internal error"})
		return
	}
	writeJSON(w, http.StatusOK, b)
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
```

### `internal/handler/bookmarks_test.go` (End-to-End `httptest` Verification)

```go
package handler_test

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/acme/bookmarks/internal/handler"
	"github.com/acme/bookmarks/internal/store"
)

func TestBookmarkLifecycle(t *testing.T) {
	mux := http.NewServeMux()
	h := handler.NewBookmarkHandler(store.NewMemoryStore())
	h.Register(mux)

	body := []byte(`{"id":"bm_1","url":"https://go.dev","title":"Go"}`)
	createReq := httptest.NewRequest(http.MethodPost, "/v1/bookmarks", bytes.NewReader(body))
	createRec := httptest.NewRecorder()
	mux.ServeHTTP(createRec, createReq)

	if createRec.Code != http.StatusCreated {
		t.Fatalf("POST status = %d, want 201", createRec.Code)
	}

	getReq := httptest.NewRequest(http.MethodGet, "/v1/bookmarks/bm_1", nil)
	getRec := httptest.NewRecorder()
	mux.ServeHTTP(getRec, getReq)

	if getRec.Code != http.StatusOK {
		t.Fatalf("GET status = %d, want 200", getRec.Code)
	}
}
```

---

## 3. Side-by-Side Comparison: This API in Go vs. Python (FastAPI)

| Aspect | Go (`net/http` + `encoding/json`) | Python (FastAPI + Pydantic + Uvicorn) |
| :--- | :--- | :--- |
| **External Dependencies** | **0** (100% standard library) | FastAPI, Starlette, Pydantic, Uvicorn, typing-extensions |
| **Container Image Size** | ~10–25 MB (`distroless` / `scratch`) | ~150–400 MB (`python:3.12-slim` + wheels) |
| **Startup / Cold Start** | ~5 ms | ~300–800 ms |
| **Concurrency Scaling** | 1 process uses all CPU cores via goroutines | Multiple Uvicorn/Gunicorn workers needed for multi-core CPU |
| **Validation Ergonomics** | Explicit `if` checks + `DisallowUnknownFields()` | Automatic declarative schemas + OpenAPI docs out of the box |
| **Developer Velocity** | Slower initial boilerplate; faster refactoring & ops | Faster initial prototyping; more runtime/packaging surface |

---

> [!cheatsheet] Capstone: A Small API in Go — Master Cheat Sheet
> ### 1. Service Architecture
> - **`cmd/api/main.go`:** Config, dependency wiring, `http.Server` timeouts, `signal.NotifyContext`, `srv.Shutdown`.
> - **`internal/handler`:** Defines small `BookmarkStore` interface, decodes/validates JSON, maps `errors.Is` to HTTP status codes.
> - **`internal/store`:** Concrete thread-safe `sync.RWMutex` or SQL implementation, respecting `ctx.Err()`.
>
> ### 2. Production Readiness Checklist
> - [ ] `gofmt -w .`, `go vet ./...`, and `go test -race -cover ./...` all pass cleanly
> - [ ] `http.MaxBytesReader` + `DisallowUnknownFields()` guard every JSON `POST`/`PUT` endpoint
> - [ ] `http.Server` sets `ReadHeaderTimeout`, `ReadTimeout`, `WriteTimeout`, and `IdleTimeout`
> - [ ] `SIGTERM` triggers `srv.Shutdown(ctx)` so zero in-flight requests are dropped on deploy

---

## Interview questions

> [!interview]
> **How do you structure a Go HTTP microservice so handlers can be unit-tested without spinning up PostgreSQL?**  
> Keep `cmd/api/main.go` strictly for wiring, define a small consumer-side interface (like `BookmarkStore`) inside `internal/handler`, and inject it via `NewBookmarkHandler(store)`. Unit tests pass an in-memory `sync.RWMutex` implementation or test fake into `httptest.NewRecorder()`, while `main.go` injects the real PostgreSQL repository.

> [!interview]
> **When would you still choose Python/FastAPI over Go for a new backend service (and vice versa)?**  
> Choose **Python/FastAPI** when the service is tightly coupled to the Python ML/AI/data-science ecosystem (PyTorch, pandas, NumPy) or when rapid schema prototyping and automatic OpenAPI generation outweigh raw throughput. Choose **Go** for high-concurrency network proxies, API gateways, microservices with strict tail-latency SLAs, CLI/infrastructure tooling, or resource-constrained containers.

> [!interview]
> **Walk through every safety guard a production `POST` JSON handler in Go should have.**  
> 1) Bound body size with `http.MaxBytesReader` to prevent OOMs; 2) use `json.NewDecoder` with `DisallowUnknownFields()` and validate required fields; 3) pass `r.Context()` into store/DB calls so client disconnects abort work; 4) map domain errors (`errors.Is`/`errors.As`) to accurate `4xx`/`5xx` status codes without leaking internal error strings; 5) wrap the router in panic-recovery and structured logging middleware.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Capstone: A Small API in Go Quiz](/practice/quiz/backend-go-capstone-api/).

<details>
<summary><strong>1. Why should <code>cmd/api/main.go</code> wire concrete dependencies rather than letting handlers instantiate database pools directly?</strong></summary>

Wiring in `main.go` keeps `internal/handler` decoupled from concrete infrastructure, allowing tests to inject in-memory fakes via interfaces.
</details>

<details>
<summary><strong>2. Why does <code>MemoryStore.Get</code> use <code>s.mu.RLock()</code> while <code>Save</code> uses <code>s.mu.Lock()</code>?</strong></summary>

`RLock()` allows multiple concurrent `GET` requests to read the map simultaneously, while `Lock()` grants exclusive access during `POST` writes to prevent concurrent map read/write crashes.
</details>

<details>
<summary><strong>3. Why should store methods check <code>ctx.Err()</code> and accept <code>ctx context.Context</code> even for an in-memory map?</strong></summary>

Accepting `ctx` keeps the `BookmarkStore` interface identical whether backed by memory or PostgreSQL, and checking `ctx.Err()` ensures already-canceled requests fail fast without doing work.
</details>

<details>
<summary><strong>4. What happens if two concurrent <code>httptest</code> requests hit <code>MemoryStore</code> during <code>go test -race ./...</code>?</strong></summary>

Because `MemoryStore` guards its map with `sync.RWMutex`, `go test -race` verifies there are zero data races. Without the mutex, `-race` would immediately fail with a `DATA RACE` report.
</details>

<details>
<summary><strong>5. Why does a Go binary container typically start in ~5 ms vs. ~500 ms for a FastAPI container?</strong></summary>

Go compiles ahead-of-time to native machine code with no interpreter startup, module import tree traversal, or runtime schema compilation.
</details>

<details>
<summary><strong>6. Where should domain sentinel errors like <code>ErrNotFound</code> be mapped to HTTP status codes like <code>404</code>?</strong></summary>

In the HTTP transport/handler layer (`internal/handler`), using `errors.Is(err, store.ErrNotFound)`—keeping HTTP concerns out of `internal/store`.
</details>

---

## Further Reading & Sources

- [Go Blog: Organizing a Go module](https://go.dev/doc/modules/layout)
- [Standard Library `log/slog` package](https://pkg.go.dev/log/slog)
- [Track Overview: Go for Backend Engineers](../README.md)

---

## Next

Previous: [Testing, Profiling and Tooling](../06-testing-profiling-and-tooling/README.md) · Track overview: [Track: Go for Backend Engineers](../README.md)
