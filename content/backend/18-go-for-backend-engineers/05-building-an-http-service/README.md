# Building an HTTP Service

<!-- hero: hld -->
**Track 18: Go for Backend Engineers · Lesson 6 of 8** · Prerequisites: [Lesson 5: Synchronization and Context](../04-synchronization-and-context/README.md)

> [!sixty]
> 1. **Go 1.22+ `http.ServeMux` supports method and path parameters natively.** Patterns like `"GET /v1/orders/{id}"` eliminate third-party router boilerplate for most REST APIs.
> 2. **Never use `http.ListenAndServe` in production.** It uses a default `http.Server` with *no* read/write/idle timeouts, leaving your service vulnerable to Slowloris socket exhaustion.
> 3. **Middleware is just `func(http.Handler) http.Handler`.** Composing logging, panic recovery, auth, and timeouts wraps the inner handler cleanly without framework magic.
> 4. **Bound and validate JSON request bodies.** Wrap `r.Body` with `http.MaxBytesReader` and use `dec.DisallowUnknownFields()` when strict payloads are required.
> 5. **Always implement graceful shutdown.** Listen for `SIGINT`/`SIGTERM` with `signal.NotifyContext` and call `srv.Shutdown(ctx)` so in-flight requests finish before the container exits.

## Roadmap

In Python, you reach for FastAPI + Pydantic + Uvicorn. In Go, the `net/http` standard library already provides a high-performance HTTP/1.1 & HTTP/2 server, method-aware routing (Go 1.22+), and graceful shutdown—you just need to configure its timeouts and middleware properly.

After this lecture you will be able to:
- Build REST endpoints with Go 1.22+ `http.ServeMux` method/path routing (`r.PathValue("id")`).
- Write composable `func(http.Handler) http.Handler` middleware for logging, panic recovery, and status-code capture.
- Configure `http.Server` timeouts (`ReadHeaderTimeout`, `ReadTimeout`, `WriteTimeout`, `IdleTimeout`) to harden against slow clients and proxy Keep-Alive races.
- Decode/encode JSON safely and wire `signal.NotifyContext` + `srv.Shutdown` for zero-downtime deploys.

> [!key]
> A production Go HTTP service needs only `net/http` + `encoding/json`—provided you configure explicit `http.Server` timeouts, cap request body sizes, and drain in-flight requests with `srv.Shutdown`.

---

## Why This Matters

Defaulting to `http.ListenAndServe(":8080", mux)` in production is one of the most common Go outages: a slow client holding open idle TCP sockets can exhaust file descriptors because `ReadTimeout` and `IdleTimeout` default to `0` (infinite). Similarly, killing a Go container on deploy without `srv.Shutdown()` abruptly severs in-flight database writes and returns `502 Bad Gateway` to users behind your load balancer.

---

## 1. Architectural Mental Model: Middleware & `http.Server` Lifecycle

Every HTTP request flows inward through a chain of `http.Handler` wrappers before reaching your route handler, and `srv.Shutdown(ctx)` stops accepting new connections while letting active handlers finish:

```mermaid
flowchart LR
    Client["Client / ALB"] --> Srv["http.Server (Timeouts)"]
    Srv --> Rec["Recovery Middleware"]
    Rec --> Log["Logging Middleware"]
    Log --> Mux["http.ServeMux (GET /v1/items/{id})"]
    Mux --> H["Route Handler"]
```

> [!model]
> Think of Go middleware like **nested security doors around a vault**: each door (`func(http.Handler) http.Handler`) inspects or wraps the request on the way in, calls `next.ServeHTTP(w, r)`, and records status/timing on the way out.

> [!pitfall]
> **Calling `http.ListenAndServe` without timeouts or forgetting `w.WriteHeader` order.**
> 1. `http.ListenAndServe` sets all server timeouts to `0` (infinite). Always construct an explicit `&http.Server{...}` with `ReadHeaderTimeout`, `ReadTimeout`, `WriteTimeout`, and `IdleTimeout`.
> 2. Headers (`w.Header().Set(...)`) must be set **before** calling `w.WriteHeader(status)` or `w.Write(...)`. Any header set afterward is silently ignored!

### `http.Server` Timeout Reference

| Field | What It Bounds | Recommended Baseline |
| :--- | :--- | :--- |
| **`ReadHeaderTimeout`** | Time to read request headers (defends against Slowloris) | `5 * time.Second` |
| **`ReadTimeout`** | Total time from accept to end of reading request body | `15 * time.Second` |
| **`WriteTimeout`** | Time from end of request header read to end of response write | `15 * time.Second` |
| **`IdleTimeout`** | Max wait for next request on a Keep-Alive socket | `120 * time.Second` (> LB idle timeout, e.g. 60s!) |

---

## 2. Production `net/http` Server with Routing, Middleware & Graceful Shutdown

```go
package main

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"
)

type CreateOrderReq struct {
	ItemID string `json:"item_id"`
	Qty    int    `json:"qty"`
}

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))

	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})
	mux.HandleFunc("GET /v1/orders/{id}", func(w http.ResponseWriter, r *http.Request) {
		id := r.PathValue("id")
		writeJSON(w, http.StatusOK, map[string]string{"order_id": id})
	})
	mux.HandleFunc("POST /v1/orders", func(w http.ResponseWriter, r *http.Request) {
		r.Body = http.MaxBytesReader(w, r.Body, 1<<20) // 1 MB limit
		var req CreateOrderReq
		dec := json.NewDecoder(r.Body)
		dec.DisallowUnknownFields()
		if err := dec.Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json"})
			return
		}
		writeJSON(w, http.StatusCreated, req)
	})

	handler := recoverMiddleware(logger, logMiddleware(logger, mux))
	srv := &http.Server{
		Addr:              ":8080",
		Handler:           handler,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	go func() {
		logger.Info("server starting", "addr", srv.Addr)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			logger.Error("server failed", "err", err)
			os.Exit(1)
		}
	}()

	<-ctx.Done()
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		logger.Error("graceful shutdown failed", "err", err)
	}
	logger.Info("server stopped cleanly")
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func recoverMiddleware(logger *slog.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				logger.Error("panic recovered", "panic", rec, "path", r.URL.Path)
				writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "internal error"})
			}
		}()
		next.ServeHTTP(w, r)
	})
}

func logMiddleware(logger *slog.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		next.ServeHTTP(w, r)
		logger.Info("request", "method", r.Method, "path", r.URL.Path, "duration_ms", time.Since(start).Milliseconds())
	})
}
```

---

> [!cheatsheet] Building an HTTP Service — Master Cheat Sheet
> ### 1. Routing, JSON & Middleware
> - **Go 1.22+ routing:** `mux.HandleFunc("GET /v1/items/{id}", h)` + `r.PathValue("id")`.
> - **Headers before status:** Set `w.Header().Set(...)` *before* `w.WriteHeader(status)`.
> - **Safe JSON decode:** Cap body with `http.MaxBytesReader` + `dec.DisallowUnknownFields()`.
>
> ### 2. Production `http.Server` Checklist
> - [ ] Never call `http.ListenAndServe` directly—configure `&http.Server{...}` with `ReadHeaderTimeout`, `ReadTimeout`, `WriteTimeout`, `IdleTimeout`
> - [ ] Set `IdleTimeout` strictly greater than your upstream load balancer's idle timeout (e.g., `120s` vs `60s`)
> - [ ] Wrap handlers with panic-recovery middleware so one bad request cannot crash the process
> - [ ] Handle `SIGTERM` via `signal.NotifyContext` and drain in-flight requests with `srv.Shutdown(shutdownCtx)`

---

## Interview questions

> [!interview]
> **Why is `http.ListenAndServe(":8080", mux)` unsafe for a production internet-facing service?**  
> `http.ListenAndServe` creates an `http.Server` with all timeouts set to `0` (infinite). Slow or malicious clients can hold connections open indefinitely without finishing headers or bodies (Slowloris attack), exhausting file descriptors and goroutines. Production services must configure `ReadHeaderTimeout`, `ReadTimeout`, `WriteTimeout`, and `IdleTimeout` explicitly.

> [!interview]
> **How does `srv.Shutdown(ctx)` work during a rolling Kubernetes deploy?**  
> When `SIGTERM` arrives, `srv.Shutdown(ctx)` immediately closes all listening sockets (stopping new connections) and closes idle Keep-Alive connections, while allowing active in-flight HTTP handlers to complete until either all handlers finish or `ctx` times out. `srv.ListenAndServe()` immediately returns `http.ErrServerClosed`, which should not be treated as a fatal error.

> [!interview]
> **In Go, why must `w.Header().Set("Content-Type", "application/json")` be called *before* `w.WriteHeader(http.StatusCreated)`?**  
> Calling `w.WriteHeader` (or `w.Write`, which implicitly calls `WriteHeader(200)`) serializes and flushes the HTTP status line and headers to the network buffer. Any `w.Header().Set(...)` calls made afterward have no effect on the response headers sent to the client.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Building an HTTP Service Quiz](/practice/quiz/backend-go-building-http-service/).

<details>
<summary><strong>1. How do you extract <code>id</code> from a Go 1.22+ route registered as <code>"GET /v1/users/{id}"</code>?</strong></summary>

Call `r.PathValue("id")` inside the handler.
</details>

<details>
<summary><strong>2. What error does <code>srv.ListenAndServe()</code> return when <code>srv.Shutdown(ctx)</code> is called?</strong></summary>

`http.ErrServerClosed`. You should check `!errors.Is(err, http.ErrServerClosed)` before treating it as a crash.
</details>

<details>
<summary><strong>3. Which <code>http.Server</code> timeout specifically mitigates Slowloris attacks where a client trickles HTTP headers byte by byte?</strong></summary>

`ReadHeaderTimeout` (e.g. `5 * time.Second`).
</details>

<details>
<summary><strong>4. What happens if you call <code>w.Header().Set("Content-Type", "application/json")</code> after <code>w.WriteHeader(200)</code>?</strong></summary>

It has no effect on the sent HTTP response because headers are already committed when `WriteHeader` (or `Write`) is called.
</details>

<details>
<summary><strong>5. How do you prevent a malicious client from sending a 2 GB JSON body to OOM your Go service?</strong></summary>

Wrap `r.Body` with `http.MaxBytesReader(w, r.Body, maxBytes)` before decoding.
</details>

<details>
<summary><strong>6. What is the standard function signature for composable Go HTTP middleware?</strong></summary>

`func(http.Handler) http.Handler`
</details>

---

## Further Reading & Sources

- [Go Blog: Routing Enhancements for Go 1.22](https://go.dev/blog/routing-enhancements)
- [Standard Library `net/http` package](https://pkg.go.dev/net/http)
- [Cloudflare Blog: The complete guide to Go net/http timeouts](https://blog.cloudflare.com/the-complete-guide-to-golang-net-http-timeouts/)

---

## Next

Next: [Testing, Profiling and Tooling](../06-testing-profiling-and-tooling/README.md) · Track overview: [Track: Go for Backend Engineers](../README.md)
