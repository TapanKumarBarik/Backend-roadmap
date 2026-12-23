# Why Go, and How It Differs from Python

<!-- hero: hld -->
**Track 18: Go for Backend Engineers · Lesson 1 of 8** · Prerequisites: Basic Python or Node.js backend experience, terminal familiarity

> [!sixty]
> 1. **Go compiles to a single static native binary.** Unlike Python (which ships source files, a virtual environment, and an interpreter), `go build` produces one self-contained executable with no runtime dependencies to install in your container.
> 2. **Static typing catches shape bugs at compile time.** Every variable, parameter, and struct field has a concrete type checked before deployment, eliminating entire classes of `AttributeError` and `KeyError` production surprises.
> 3. **Zero values replace `None` surprises.** Uninitialized variables in Go take predictable defaults (`0`, `""`, `false`, `nil` for pointers/slices/maps/interfaces), making structs usable without defensive constructor boilerplate.
> 4. **Concurrency is built into the runtime scheduler.** Go multiplexes thousands of lightweight goroutines (~2 KB initial stack) onto OS threads without Python's GIL or `async`/`await` function coloring.
> 5. **One standard toolchain eliminates bike-shedding.** `go mod`, `gofmt`, `go test`, and `go vet` ship with the language, replacing `pip`/`poetry`/`pytest`/`black`/`flake8` assembly.

## Roadmap

When you move from Python or Node.js to Go for backend services, the hardest part is not syntax—it is unlearning dynamic-runtime habits around packaging, memory, and concurrency.

After this lecture you will be able to:
- Contrast Go's ahead-of-time native compilation and static typing with Python's interpreted, dynamically typed execution model.
- Organize a backend service using `go.mod`, packages, exported vs. unexported identifiers, and `internal/` boundaries.
- Explain why Go avoids Python's Global Interpreter Lock (GIL) and `async`/`await` function coloring using M:N goroutine scheduling.
- Build, format, vet, and run a minimal HTTP service using the Go standard library.

> [!key]
> Go trades dynamic flexibility for compile-time predictability, fast cold starts, single-binary deployments, and cheap concurrency—making it ideal for high-throughput network services and infrastructure tools.

---

## Why This Matters

In Python, shipping a FastAPI service means bundling an interpreter, a `venv` or lockfile, C-extension wheels, and an ASGI server like Uvicorn behind Gunicorn workers. A single missing dependency or a blocking call inside an `async def` handler can stall an entire worker process.

Go was designed at Google specifically for networked backend services where teams need fast builds, predictable tail latency, low memory overhead, and straightforward deployment. Understanding *how* Go differs from Python prevents you from writing "Python in Go syntax" and lets you take advantage of Go's binary distribution, static guarantees, and concurrency model from day one.

---

## 1. Architectural Mental Model: Compiled Binary vs. Managed Runtime

When you deploy Python, the container runs `python` (a C interpreter) that parses `.py` files or `.pyc` bytecode at startup and executes them under the Global Interpreter Lock (GIL). When you deploy Go, `go build` compiles your code, the standard library, and the Go runtime (garbage collector + goroutine scheduler) into one machine-code binary.

```mermaid
flowchart LR
    subgraph Python["Python Deployment (Container ~150-400 MB)"]
        PCode["app.py + wheels"] --> PInterp["CPython Interpreter + GIL"]
        PInterp --> ASGI["Uvicorn / Gunicorn Workers"]
    end
    subgraph Go["Go Deployment (Container ~10-25 MB)"]
        GBin["Single Static Binary (App + GC + Scheduler)"] --> OS["Linux Kernel"]
    end
```

> [!model]
> Think of Python as **shipping a chef plus a recipe book and a pantry** (interpreter + `venv` + source files), while Go is **shipping a pre-assembled vending machine** (a single compiled binary that starts in milliseconds with zero external runtime dependencies).

> [!pitfall]
> **Thinking of Go as "Python without parentheses" or a systems language without GC.** Go *does* have a garbage collector (tuned for sub-millisecond pauses), and it intentionally omits exceptions, inheritance, and implicit type conversions. Trying to force Python class hierarchies or `try/except` patterns onto Go leads to brittle, non-idiomatic code.

### Key Differences at a Glance

| Dimension | Python (CPython + FastAPI) | Go (1.22+) | Backend Impact |
| :--- | :--- | :--- | :--- |
| **Execution Model** | Interpreted bytecode | Ahead-of-time native machine code | Go starts in ~5 ms; no warm-up or JIT |
| **Type Checking** | Dynamic (optional `mypy` / `pyright`) | Static, compiled, structural interfaces | Shape mismatches fail `go build`, not at 3 a.m. |
| **CPU Parallelism** | GIL limits 1 thread per process for Python bytecode | M:N scheduler runs goroutines across all CPU cores | One Go process saturates all cores natively |
| **Async Model** | `async`/`await` colors every caller | Synchronous-looking code yields automatically on I/O | No `asyncio` event-loop blocking traps |
| **Deployment Artifact** | Interpreter + `site-packages` + source | Single static binary (`CGO_ENABLED=0`) | Distroless/scratch Docker images (~15 MB) |
| **Visibility Control** | Convention (`_private` prefix) | Compiler-enforced (`Capitalized` = exported) | Unexported symbols cannot be accessed outside package |
| **Error Handling** | Exceptions (`try`/`except`) | Explicit `error` return values | Control flow stays visible at every call site |

---

## 2. Modules, Packages, and Visibility

In Python, any directory with `.py` files can be imported, and `_name` is only a polite convention. Go enforces strict package boundaries at compile time:

1. **Module (`go.mod`):** The root of your project (e.g. `module github.com/acme/orders-api`), analogous to `pyproject.toml`.
2. **Package:** Every `.go` file in the same directory belongs to the same package (`package main`, `package store`). Files in a package share access to all package symbols.
3. **Exported vs. Unexported:** An identifier starting with an **uppercase** letter (`Server`, `HandleOrder`) is exported (public). A **lowercase** identifier (`dbPool`, `parseID`) is unexported (private to that package).
4. **`internal/` directory:** Any package under `internal/` can *only* be imported by code rooted in the parent of `internal/`. The Go compiler rejects external imports.

```text
orders-api/
├── go.mod                  # Module path & Go version + direct/indirect deps
├── go.sum                  # Cryptographic hashes for reproducible builds
├── cmd/
│   └── api/
│       └── main.go         # package main (entrypoint binary)
└── internal/
    ├── config/
    │   └── config.go       # package config (private to orders-api)
    └── server/
        └── server.go       # package server (private to orders-api)
```

---

## 3. First Go Service vs. Python (FastAPI / stdlib)

Compare a minimal `/health` HTTP service in Python and Go. Notice that Go's standard library (`net/http`) includes a production-grade, concurrent HTTP/1.1 and HTTP/2 server—no external ASGI server required.

```python
# python_health.py (requires: pip install fastapi uvicorn)
from fastapi import FastAPI

app = FastAPI()

@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}

# Run with: uvicorn python_health:app --host 0.0.0.0 --port 8080
```

```go
// main.go (zero third-party dependencies)
package main

import (
	"encoding/json"
	"log"
	"net/http"
)

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]string{"status": "ok"})
	})

	log.Println("listening on :8080")
	log.Fatal(http.ListenAndServe(":8080", mux))
}
```

### Toolchain Commands You Will Use Every Day

| Command | Python Equivalent | What It Does |
| :--- | :--- | :--- |
| `go mod init github.com/acme/svc` | `poetry init` / `uv init` | Creates `go.mod` in the current directory |
| `go run ./cmd/api` | `python main.py` | Compiles to a temp binary and runs it |
| `go build -o bin/api ./cmd/api` | N/A (interprets source) | Compiles a standalone native binary |
| `gofmt -w .` | `black .` / `ruff format` | Formats all `.go` files to the one official style |
| `go vet ./...` | `ruff` / `flake8` | Catches suspicious constructs (e.g. `Printf` mismatches) |
| `go test ./...` | `pytest` | Runs all `*_test.go` tests across all packages |

---

## 4. Production War Story: The Blocking Call That Froze 1,000 Requests

| Field | Incident Details |
| :--- | :--- |
| **Context** | Python FastAPI service migrated to Go after repeated event-loop stalls |
| **Symptom** | Under Python `asyncio`, a single synchronous `requests.get()` call inside an `async def` route blocked the entire Uvicorn worker for 3 seconds, spiking p99 latency across unrelated endpoints |
| **Go Equivalent Behavior** | In Go's `net/http`, every incoming request runs in its own goroutine; if one handler blocks on network I/O, the Go netpoller parks only that goroutine and schedules other goroutines onto the OS thread |

---

> [!cheatsheet] Why Go & How It Differs from Python — Master Cheat Sheet
> ### 1. Core Language & Runtime Model
> - **Static binary:** `go build` bundles your code, stdlib, GC, and M:N scheduler into one executable.
> - **Zero values:** `int` -> `0`, `string` -> `""`, `bool` -> `false`, pointers/slices/maps -> `nil`.
> - **Visibility:** Uppercase = exported (`PublicFunc`); lowercase = package-private (`helperFunc`).
>
> ### 2. Toolchain & Project Layout Checklist
> - [ ] Initialize modules with `go mod init <module-path>`
> - [ ] Keep internal domain packages under `internal/` so external modules cannot couple to them
> - [ ] Run `gofmt -w .` and `go vet ./...` before every commit
> - [ ] Build static Linux containers with `CGO_ENABLED=0 GOOS=linux go build`

---

## Interview questions

> [!interview]
> **Why does Go often use less memory and fewer containers than Python for I/O-bound microservices?**  
> Go compiles to native machine code without an interpreter per process, and its M:N scheduler runs thousands of goroutines (~2 KB initial stack each) across all CPU cores inside a single process. Python services typically run multiple Gunicorn/Uvicorn worker processes to bypass the GIL, duplicating interpreter memory and framework state across every worker.

> [!interview]
> **How does Go's visibility model differ from Python's, and how do you enforce module boundaries?**  
> Python relies on naming conventions (`_helper`), which callers can still import and access. Go enforces visibility at compile time: only identifiers starting with an uppercase letter are exported from a package, and packages placed under an `internal/` directory cannot be imported by code outside that `internal/` directory's parent tree.

> [!interview]
> **Why doesn't Go have `async`/`await` keywords?**  
> Go handles concurrency via goroutines and a runtime network poller (`netpoller`). You write straightforward synchronous-looking code; when a goroutine performs blocking I/O (like reading a socket or sleeping), the Go runtime parks that goroutine and runs another ready goroutine on the OS thread—eliminating function coloring ("sync vs async" split) while preserving high concurrency.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Why Go & How It Differs from Python Quiz](/practice/quiz/backend-go-why-go/).

<details>
<summary><strong>1. What is the output artifact of <code>go build</code> for a <code>package main</code> application?</strong></summary>

A single self-contained native executable binary containing your compiled code, used standard library packages, the garbage collector, and the goroutine scheduler.
</details>

<details>
<summary><strong>2. In Go, how do you make a struct or function accessible to another package?</strong></summary>

Start its identifier with an uppercase letter (e.g., `OrderService` or `NewServer`). Lowercase identifiers are unexported and visible only within the same package.
</details>

<details>
<summary><strong>3. What is the purpose of an <code>internal/</code> directory in a Go module?</strong></summary>

The Go compiler forbids any module or package outside the parent directory of `internal/` from importing packages inside `internal/`, enforcing encapsulation at the module boundary.
</details>

<details>
<summary><strong>4. What are the zero values of an uninitialized <code>int</code>, <code>string</code>, <code>bool</code>, and <code>*User</code> in Go?</strong></summary>

`0`, `""` (empty string), `false`, and `nil`.
</details>

<details>
<summary><strong>5. Why can one Go process utilize 8 CPU cores simultaneously while a single CPython process cannot for Python bytecode?</strong></summary>

CPython's Global Interpreter Lock (GIL) allows only one thread to execute Python bytecode at a time per process. Go has no GIL; its M:N scheduler distributes goroutines across multiple OS threads (`GOMAXPROCS`) running in parallel on all cores.
</details>

<details>
<summary><strong>6. Which standard Go command formats code and which checks for common static mistakes?</strong></summary>

`gofmt` formats code to the canonical Go style, and `go vet` inspects code for suspicious constructs like invalid `Printf` format verbs or unreachable code.
</details>

---

## Further Reading & Sources

- [Go Tour: Packages, variables, and functions](https://go.dev/tour/basics/1)
- [Effective Go](https://go.dev/doc/effective_go)
- [Go Modules Reference](https://go.dev/ref/mod)

---

## Next

Next: [Types, Structs and Interfaces](../01-types-structs-and-interfaces/README.md) · Track overview: [Track: Go for Backend Engineers](../README.md)
