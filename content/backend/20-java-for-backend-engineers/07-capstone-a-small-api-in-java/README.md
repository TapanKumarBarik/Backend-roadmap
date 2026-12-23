# Capstone: A Small API in Java

<!-- hero: hld -->
**Track 20: Java for Backend Engineers · Lesson 8 of 8** · Prerequisites: [Testing and Observability](../06-testing-and-observability/README.md)

> [!sixty]
> 1. **A production-ready Java API combines every layer of this track.** Java 21 `record` DTOs, constructor-injected `@Service` logic, `@Valid` + `ProblemDetail` error handling, `JdbcClient`/JPA with HikariCP + Flyway, and Testcontainers + Actuator observability.
> 2. **Design idempotent, explicit HTTP contracts first.** `POST /api/links` (with `201 Created`, `Location` header, and optional `Idempotency-Key`) and `GET /r/{code}` (`302 Found`) model real backend API design.
> 3. **Keep persistence clean and fast.** Index lookup keys (`UNIQUE (short_code)`), keep `@Transactional` strictly around DB writes, and set `spring.jpa.open-in-view=false`.
> 4. **Java + Spring Boot vs. Python + FastAPI is a clear operational tradeoff.** FastAPI wins on minimal boilerplate and rapid prototyping; Spring Boot + Java 21 wins on static type safety, JIT steady-state throughput, virtual-thread concurrency, and mature JVM observability.
> 5. **Verify the full loop end-to-end before shipping.** Run unit tests + Testcontainers Postgres tests, build the multi-stage container, and smoke-test `/actuator/health` and `/actuator/prometheus`.

## Roadmap

In this final capstone, we assemble everything from Lessons 00–06 into a complete, production-shaped **URL Shortener API** in Java 21 and Spring Boot 3—and compare its architecture, ergonomics, and runtime characteristics side by side with the same service in Python + FastAPI.

After this lecture you will be able to:
- Design and implement a small, production-grade REST API (`POST /api/links`, `GET /r/{code}`, `GET /api/links/{code}/stats`) in Java 21 + Spring Boot 3.
- Wire Flyway migrations, `JdbcClient` parameterized SQL, HikariCP, Bean Validation, and RFC 9457 `ProblemDetail` error handling together.
- Write a complete Testcontainers PostgreSQL integration test verifying HTTP status codes, redirects, and 404/400 error contracts.
- Compare Java/Spring Boot and Python/FastAPI objectively across startup time, memory, concurrency, type safety, and ecosystem fit.

> [!key]
> A small, well-factored Java API needs **minimal ceremony** when built with Java 21 `record`s, `JdbcClient`, `ProblemDetail`, and Spring Boot auto-configuration—while giving you compile-time safety, virtual threads, and production observability out of the box.

---

## Why This Matters

Tutorials often stop at `HelloController` returning a hardcoded string, leaving a huge gap between "hello world" and a real service you'd deploy behind a load balancer. By building one cohesive, realistic API—complete with database schema migration, validation, error handling, tests, and observability—you have a reusable blueprint for every Java backend service you build next.

---

## 1. Architectural Mental Model: The Capstone URL Shortener API

```mermaid
flowchart LR
    Client["HTTP Client"] --> Controller["LinkController<br/>(@RestController + @Valid)"]
    Controller --> Service["LinkService<br/>(Stateless @Service + Micrometer)"]
    Service --> Repo["LinkRepository<br/>(JdbcClient + HikariCP)"]
    Repo --> DB[("PostgreSQL 16<br/>(Flyway V1__links.sql)")]
    Controller -.->|LinkNotFound / Invalid| Advice["GlobalExceptionHandler<br/>(ProblemDetail)"]
```

### API Contract

| Endpoint | Request | Success Response | Error Cases |
| :--- | :--- | :--- | :--- |
| `POST /api/links` | `{"url": "https://example.com"}` | `201 Created` + `{"code": "a1b2c3", "shortUrl": "..."}` + `Location` header | `400 Bad Request` (`ProblemDetail` on invalid/blank URL) |
| `GET /r/{code}` | Path `code` | `302 Found` + `Location: https://example.com` (increments `clicks`) | `404 Not Found` (`ProblemDetail`) |
| `GET /api/links/{code}/stats` | Path `code` | `200 OK` + `{"code": "...", "url": "...", "clicks": 42}` | `404 Not Found` (`ProblemDetail`) |

> [!model]
> Think of this capstone like a **complete reference car chassis**: every subsystem (engine = JVM + Virtual Threads, transmission = Spring MVC + Jackson, fuel system = HikariCP + `JdbcClient`, dashboard = Actuator + Prometheus, crash test = Testcontainers) is wired together and verified on the test track.

> [!pitfall]
> **Using `SELECT` then `UPDATE` non-atomically for click counting or missing `http://`/`https://` URL validation.** Incrementing `clicks` in Java memory (`clicks + 1`) loses updates under concurrent redirects—always use atomic SQL `SET clicks = clicks + 1`. And never allow `javascript:` URIs in a URL shortener (`@Pattern` or `URI` scheme allowlist `http`/`https`) to prevent open-XSS redirect vectors.

---

## 2. Complete Capstone Implementation

### 1. Flyway Migration (`src/main/resources/db/migration/V1__create_links.sql`)

```sql
CREATE TABLE links (
    code       VARCHAR(16) PRIMARY KEY,
    target_url TEXT NOT NULL,
    clicks     BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 2. DTOs, Repository (`JdbcClient`), Service & Controller

```java
// LinkDtos.java
public record CreateLinkRequest(
    @NotBlank @Pattern(regexp = "^https?://.+", message = "URL must start with http:// or https://")
    String url
) {}

public record LinkResponse(String code, String url, long clicks) {}

// LinkRepository.java
@Repository
public class LinkRepository {
    private final JdbcClient jdbc;

    public LinkRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public void insert(String code, String targetUrl) {
        jdbc.sql("INSERT INTO links (code, target_url) VALUES (:code, :url)")
            .param("code", code)
            .param("url", targetUrl)
            .update();
    }

    public Optional<String> incrementAndGetTarget(String code) {
        return jdbc.sql("""
                UPDATE links
                SET clicks = clicks + 1
                WHERE code = :code
                RETURNING target_url
                """)
            .param("code", code)
            .query(String.class)
            .optional();
    }

    public Optional<LinkResponse> findStats(String code) {
        return jdbc.sql("SELECT code, target_url AS url, clicks FROM links WHERE code = :code")
            .param("code", code)
            .query(LinkResponse.class)
            .optional();
    }
}

// LinkController.java
@RestController
public class LinkController {
    private final LinkService service;

    public LinkController(LinkService service) {
        this.service = service;
    }

    @PostMapping("/api/links")
    public ResponseEntity<LinkResponse> create(@Valid @RequestBody CreateLinkRequest req) {
        var created = service.create(req.url());
        return ResponseEntity.created(URI.create("/r/" + created.code())).body(created);
    }

    @GetMapping("/r/{code}")
    public ResponseEntity<Void> redirect(@PathVariable String code) {
        var target = service.resolveAndTrack(code);
        return ResponseEntity.status(HttpStatus.FOUND)
            .location(URI.create(target))
            .build();
    }

    @GetMapping("/api/links/{code}/stats")
    public LinkResponse stats(@PathVariable String code) {
        return service.getStats(code);
    }
}
```

---

## 3. Production War Story Post-Mortem: Lost Click Counts Under Concurrent Redirects

| Field | Incident Details |
| :--- | :--- |
| **Severity** | **SEV-2** (Analytics Data Loss Under Viral Link Spike) |
| **Detection / Resolution Time** | Detected in 15 minutes via billing mismatch / Resolved in 10 minutes |
| **Impact** | Reported click counts were ~40% lower than actual `302` redirects served |

### What Happened

In an early version of `redirect()`, the service ran `SELECT clicks, target_url FROM links WHERE code = ?`, computed `clicks + 1` in Java, and ran `UPDATE links SET clicks = ? WHERE code = ?`. Under 500 concurrent clicks/sec on a viral link, concurrent virtual threads read the same old `clicks` value and overwrote each other's updates.

```mermaid
sequenceDiagram
    autonumber
    participant T1 as Thread 1
    participant T2 as Thread 2
    participant DB as PostgreSQL (clicks = 100)

    T1->>DB: SELECT clicks -> 100
    T2->>DB: SELECT clicks -> 100
    T1->>DB: UPDATE SET clicks = 101
    T2->>DB: UPDATE SET clicks = 101 (Lost update!)
```

### Root Cause Analysis

1. **Read-Modify-Write Race in App Tier:** Computing `clicks + 1` outside the database lost concurrent increments.

### The Fix & Architectural Hardening

> [!IMPORTANT]
> **Perform counter increments atomically inside SQL** using `UPDATE links SET clicks = clicks + 1 WHERE code = :code RETURNING target_url`—one round trip, zero lost updates, and no `SELECT` needed.

---

## 4. Java (Spring Boot) vs. Python (FastAPI): Side-by-Side Comparison

| Dimension | Java 21 + Spring Boot 3 | Python 3.12 + FastAPI |
| :--- | :--- | :--- |
| **Typing & Refactoring** | Compile-time static types (`record`, `sealed`, generics) | Runtime validation (Pydantic) + optional `mypy`/`pyright` |
| **Concurrency Model** | Virtual Threads (`100k+` blocking I/O tasks with normal sync code) | `asyncio` event loop (must use `async`/`await` libraries everywhere) |
| **Cold Start & Idle RAM** | ~1.5–3 s startup, ~180–300 MB RAM (unless GraalVM native) | ~0.3–0.8 s startup, ~50–100 MB RAM |
| **Steady-State CPU Throughput** | Very high (HotSpot C2 JIT native code) | Lower for CPU-heavy work (GIL unless multi-process/C-extensions) |
| **DB & Observability Ecosystem** | HikariCP + Flyway + Micrometer + OTel built-in | SQLAlchemy/asyncpg + Alembic + OTel SDK |
| **When to Pick** | Long-lived core services, high concurrency, strict contracts, large teams | Rapid prototypes, ML/AI orchestration, lightweight glue APIs |

---

## 5. Practice Labs & End-to-End Verification

> [!exercise] Lab 1: End-to-End Integration Test with Testcontainers
> **Goal:** Verify `POST /api/links` → `GET /r/{code}` → `GET /api/links/{code}/stats` against real PostgreSQL.
>
> <details>
> <summary>Step-by-Step Solution</summary>
>
> 1. Boot `PostgreSQLContainer<>("postgres:16-alpine")` with `@ServiceConnection`.
> 2. `POST /api/links` with `{"url": "https://backendroadmap.com"}` → assert `201 Created` and `Location` header.
> 3. Configure a non-redirecting `TestRestTemplate` / `RestClient` and call `GET /r/{code}` → assert `302 Found` and `Location: https://backendroadmap.com`.
> 4. Call `GET /api/links/{code}/stats` → assert `clicks == 1`.
> 5. Call `POST /api/links` with `{"url": "javascript:alert(1)"}` → assert `400 Bad Request` `ProblemDetail`.
>
> </details>

> [!exercise] Spot the Bug: Why Does This Redirect Endpoint Return `400` or Fail Open?
> ```java
> // Missing scheme validation on CreateLinkRequest:
> public record CreateLinkRequest(@NotBlank String url) {}
> ```
>
> <details>
> <summary>Show Diagnosis & Fix</summary>
>
> **Bug:** `@NotBlank` allows `javascript:alert(1)` or relative paths like `//evil.com`.
> **Fix:** Enforce `@Pattern(regexp = "^https?://.+")` (or parse `URI.create(url)` and verify `scheme` is `http` or `https` and `host != null`).
>
> </details>

---

> [!cheatsheet] Capstone Java API — Master Cheat Sheet
> ### 1. End-to-End Service Stack
> - **HTTP:** `@RestController` + `@Valid` `record` DTOs + `@RestControllerAdvice` (`ProblemDetail`).
> - **Business Logic:** Stateless `@Service` with constructor injection + Micrometer metrics.
> - **Persistence:** `JdbcClient` / JPA + HikariCP + Flyway migrations + `open-in-view=false`.
> - **Runtime:** Java 21 + Virtual Threads + `server.shutdown=graceful` + `-XX:MaxRAMPercentage=75.0`.
>
> ### 2. Pre-Deploy Verification Checklist
> - [ ] Pure unit tests + `@WebMvcTest` + Testcontainers Postgres tests all pass (`./mvnw test`)
> - [ ] Atomic SQL updates used for counters/idempotency (`UPDATE ... RETURNING`)
> - [ ] URL/input schemes validated at the HTTP boundary
> - [ ] Multi-stage non-root JRE Docker image verified with `/actuator/health/readiness`

---

## Interview questions

> [!interview]
> **How would you prevent two concurrent `GET /r/{code}` requests from losing a click increment in PostgreSQL?**  
> Never read `clicks` into Java, add `1`, and write it back. Perform the increment atomically in a single SQL statement: `UPDATE links SET clicks = clicks + 1 WHERE code = :code RETURNING target_url`. PostgreSQL acquires a row lock for the `UPDATE`, serializing concurrent increments with zero lost updates in one round trip.

> [!interview]
> **When would you choose Java 21 + Spring Boot over Python + FastAPI for a new backend service?**  
> Choose Java 21 + Spring Boot for high-throughput, long-lived core services where compile-time static typing, HotSpot C2 JIT performance, virtual threads (blocking-style code at async scale), and batteries-included Micrometer/HikariCP/Flyway tooling pay off. Choose FastAPI for rapid prototyping, ML/AI inference wrappers, or ultra-low-memory serverless workloads.

> [!interview]
> **Walk through how you make a Spring Boot API safe for zero-downtime Kubernetes rolling deployments.**  
> Expose `/actuator/health/liveness` and `/actuator/health/readiness`, enable `server.shutdown=graceful` with a 30s drain timeout, keep HikariCP `max-lifetime` shorter than DB/proxy idle timeouts, size the JVM with `-XX:MaxRAMPercentage=75.0`, and run Flyway backward-compatible migrations before rolling out new pods.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Capstone Java API Quiz](/practice/quiz/backend-java-capstone-api/).

<details>
<summary><strong>1. Why does <code>UPDATE links SET clicks = clicks + 1 WHERE code = :code RETURNING target_url</code> beat a separate <code>SELECT</code> + <code>UPDATE</code>?</strong></summary>

It executes atomically in PostgreSQL (no lost updates under concurrency) and requires only 1 database round trip instead of 2.
</details>

<details>
<summary><strong>2. What HTTP status code and header should a URL shortener's <code>GET /r/{code}</code> return?</strong></summary>

`302 Found` (or `301`/`308` if permanent caching is desired) with a `Location` header pointing to the target URL.
</details>

<details>
<summary><strong>3. Why must a URL shortener validate that submitted URLs start with <code>http://</code> or <code>https://</code>?</strong></summary>

To reject dangerous schemes like `javascript:` or `data:` that could be abused for XSS or open-redirect attacks.
</details>

<details>
<summary><strong>4. Which HTTP status code should <code>POST /api/links</code> return when a new short link is created?</strong></summary>

`201 Created`, ideally with a `Location` header pointing to the created resource.
</details>

<details>
<summary><strong>5. In comparing Java + Spring Boot vs. Python + FastAPI, which typically has lower cold-start memory and startup time?</strong></summary>

Python + FastAPI (~50–100 MB RAM, sub-second startup), whereas JVM Spring Boot trades slightly higher baseline RAM/startup for C2 JIT throughput and virtual-thread scaling.
</details>

<details>
<summary><strong>6. What happens when a client requests <code>GET /r/unknown</code> if your <code>LinkNotFoundException</code> is handled by <code>@RestControllerAdvice</code>?</strong></summary>

The handler returns `404 Not Found` with an RFC 9457 `ProblemDetail` JSON body instead of a raw `500` stack trace.
</details>

---

## Further Reading & Sources

- [Spring Boot Reference: Production-Ready Features](https://docs.spring.io/spring-boot/reference/actuator/index.html)
- [PostgreSQL Documentation: UPDATE ... RETURNING](https://www.postgresql.org/docs/current/sql-update.html)

---

## Next

Previous: [Testing and Observability](../06-testing-and-observability/README.md) · Track overview: [Track: Java for Backend Engineers](../README.md)
