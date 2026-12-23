# Testing and Observability

<!-- hero: hld -->
**Track 20: Java for Backend Engineers · Lesson 7 of 8** · Prerequisites: [Persistence: JDBC, JPA and Connection Pools](../05-persistence-jdbc-jpa-and-connection-pools/README.md)

> [!sixty]
> 1. **Test fast in memory, verify real SQL with Testcontainers.** Use plain JUnit 5 + Mockito/fakes for domain logic (milliseconds), `@WebMvcTest` for HTTP/validation contracts, and **Testcontainers** (`postgres:16-alpine`) for real SQL/Flyway integration tests instead of H2 in-memory fakes.
> 2. **H2 hides PostgreSQL bugs.** H2 differs on JSONB, `ON CONFLICT`, locking, and SQL dialect—only a real Postgres container catches Flyway and JPA query bugs before production.
> 3. **Emit structured JSON logs with `MDC` correlation IDs (`traceId`, `orderId`).** Plain `System.out.println` or unstructured strings are unsearchable at scale; SLF4J + Logback JSON + Micrometer Tracing automatically attach `traceId` and `spanId` to every log line.
> 4. **Micrometer + Spring Boot Actuator power vendor-neutral metrics and traces.** Expose `/actuator/prometheus` for RED metrics (Rate, Errors, Duration) and HikariCP/JVM gauges, and ship OpenTelemetry spans without vendor lock-in.
> 5. **Containerize with multi-stage JRE builds and non-root users.** Build the JAR in a `jdk` stage, run it in a slim `jre` stage with `USER nonroot`, `HEALTHCHECK`, and `-XX:MaxRAMPercentage=75.0`.

## Roadmap

Shipping a Java service without automated integration tests, structured logs, metrics, and a hardened container image means flying blind in production. When a `500` or latency spike hits at 2 AM, observability is what separates a 5-minute diagnosis from a 2-hour guessing game.

After this lecture you will be able to:
- Design a fast, high-confidence test pyramid using **JUnit 5**, `@WebMvcTest` (`MockMvc`), and **Testcontainers** (`@ServiceConnection`).
- Instrument custom business metrics (`Counter`, `Timer`) with **Micrometer** and inspect `/actuator/prometheus` and `/actuator/health`.
- Correlate every log line across HTTP handlers and virtual threads using **SLF4J MDC** and **Micrometer Tracing** (OpenTelemetry).
- Package a Spring Boot service into a minimal, non-root **multi-stage Docker container** with graceful shutdown and container-aware JVM flags.

> [!key]
> Test **business rules without Spring**, test **HTTP contracts with `@WebMvcTest`**, test **SQL/migrations against real PostgreSQL via Testcontainers**, and ship **structured logs + Micrometer metrics** in a slim non-root JRE container.

---

## Why This Matters

Every production team eventually learns two hard lessons:
1. **"All our H2 tests passed, why did Flyway fail in staging?"** H2 is a toy approximation of PostgreSQL. Using Testcontainers with `@ServiceConnection` takes ~2 seconds to boot a real Postgres container and catches real SQL, constraint, and migration bugs on every PR.
2. **"We have logs, but which 3 lines belong to the failing checkout?"** Without `traceId` / `requestId` in SLF4J `MDC` and Prometheus histograms (`http_server_requests_seconds`), you cannot tell whether p99 latency spiked in Tomcat, HikariCP, or PostgreSQL.

---

## 1. Architectural Mental Model: The Java Test Pyramid & Telemetry Pipeline

```mermaid
flowchart TD
    subgraph Pyramid["Testing Pyramid"]
        E2E["Full-Stack Integration (@SpringBootTest + Testcontainers Postgres)"]
        Slice["Web / Data Slices (@WebMvcTest, @DataJpaTest)"]
        Unit["Pure Unit Tests (JUnit 5 + Fakes/Mockito — No Spring Context)"]
    end

    subgraph Telemetry["Observability Pipeline"]
        App["Spring Boot Service"] -->|SLF4J + MDC traceId| Logs["Structured JSON Logs (stdout)"]
        App -->|Micrometer| Metrics["/actuator/prometheus (RED + HikariCP + JVM)"]
        App -->|OTel Bridge| Traces["Distributed Traces (OTLP -> Tempo/Jaeger)"]
    end
```

> [!model]
> Think of **Logs, Metrics, and Traces** as an aircraft's instruments: **Metrics** are the dashboard gauges (`p99 latency`, `HikariCP active connections`, `5xx rate`) that tell you *something is wrong right now*; **Traces** are the flight path showing *which hop* (Controller vs. Postgres vs. Stripe) burned the milliseconds; **Structured Logs** with `traceId` are the black-box transcript explaining *why* that specific request failed.

> [!pitfall]
> **Using `@SpringBootTest` for every unit test or H2 for PostgreSQL integration tests.** Booting the full Spring context + Hibernate for 500 tiny unit tests turns a 2-second test suite into a 4-minute slog, while testing Postgres SQL against H2 gives false confidence and breaks in production. Keep unit tests pure Java, and use `@Testcontainers` + `@ServiceConnection` for real DB verification.

---

## 2. Systematic Comparison Grids

### Spring Boot Test Annotations Compared

| Annotation | What Boots? | Speed | Best Use Case |
| :--- | :--- | :--- | :--- |
| **Plain JUnit 5** (no Spring) | Just your class + fake/mock | ~5 ms | Domain logic, pricing, state machines |
| **`@WebMvcTest(OrderController.class)`** | Web layer + Jackson + `@Valid` + `@RestControllerAdvice` | ~0.5 s | HTTP status codes, JSON serialization, validation errors |
| **`@DataJpaTest` + `@Testcontainers`** | JPA + Flyway + real Postgres container | ~2–4 s | Custom JPQL, `JOIN FETCH`, constraints, migrations |
| **`@SpringBootTest(webEnvironment = RANDOM_PORT)`** | Full app + real HTTP + Testcontainers | ~3–6 s | Critical end-to-end smoke tests |

### The Three Pillars of Observability in Spring Boot 3

| Pillar | Java / Spring Library | Endpoint / Output | What to Watch |
| :--- | :--- | :--- | :--- |
| **Metrics** | Micrometer (`MeterRegistry`) | `GET /actuator/prometheus` | `http_server_requests_seconds`, `hikaricp_connections_pending`, `jvm_gc_pause_seconds` |
| **Logs** | SLF4J + Logback (JSON encoder) + `MDC` | `stdout` (12-factor container logs) | `level`, `traceId`, `spanId`, `orderId`, `durationMs` |
| **Traces** | `micrometer-tracing-bridge-otel` | OTLP (`4317`/`4318`) | End-to-end spans across HTTP, JDBC, and downstream `RestClient` |

---

## 3. Production War Story Post-Mortem: The Unsearchable Outage & H2 False Positive

| Field | Incident Details |
| :--- | :--- |
| **Severity** | **SEV-1** (Flyway Migration Failure + Blind Triage) |
| **Detection / Resolution Time** | Detected immediately on deploy / Resolved in 35 minutes |
| **Impact** | Production deploy rolled back; engineers spent 25 minutes grepping unstructured logs |

### What Happened

A developer added a `JSONB` column and an `ON CONFLICT (idempotency_key) DO NOTHING` upsert query. All CI tests passed because CI ran against **H2 in PostgreSQL compatibility mode**, which silently accepted simplified SQL in tests. In production PostgreSQL, the Flyway migration failed on startup, and because logs were plain multi-line text without JSON formatting or `MDC` context, Kubernetes log aggregation split stack traces across dozens of unlinked log events.

```mermaid
sequenceDiagram
    autonumber
    participant CI as GitHub Actions (H2 In-Memory)
    participant Prod as Prod Pod (Real PostgreSQL 16)
    participant Logs as Log Aggregator

    CI->>CI: Tests pass against H2 fake DB!
    Prod->>Prod: Flyway V4__idempotency.sql fails on PostgreSQL
    Prod->>Logs: Unstructured multi-line stack trace -> split into 40 separate events!
```

### Root Cause Analysis

1. **H2 != PostgreSQL:** H2 masked syntax and constraint differences until production startup.
2. **Unstructured Multi-Line Logs:** Plain text stack traces broke log parsers, and missing `traceId` made request correlation impossible.

### The Fix & Architectural Hardening

> [!IMPORTANT]
> **Always run DB integration tests against the real database engine via Testcontainers** (`@ServiceConnection`), and configure **single-line JSON structured logging** in production (`logging.structured.format.console=ecs` in Spring Boot 3.4+ or `logstash-logback-encoder`).

---

## 4. Practical Examples: Testcontainers, Micrometer & Multi-Stage Dockerfile

### Integration Test with Testcontainers (`@ServiceConnection`)

```java
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
class OrderApiIntegrationTest {

    @Container
    @ServiceConnection // Spring Boot 3.1+ auto-wires spring.datasource.* from this container!
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @Autowired
    TestRestTemplate restTemplate;

    @Test
    void createsAndFetchesOrder() {
        var req = new CreateOrderRequest("cust-42", 2500L);
        var created = restTemplate.postForEntity("/api/orders", req, OrderResponse.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(created.getBody().id()).isNotNull();
    }
}
```

### Custom Micrometer Metric + SLF4J `MDC`

```java
@Service
public class OrderMetrics {
    private final Counter ordersCreated;

    public OrderMetrics(MeterRegistry registry) {
        this.ordersCreated = Counter.builder("orders.created.total")
            .description("Total orders successfully created")
            .register(registry);
    }

    public void recordCreated(String orderId) {
        ordersCreated.increment();
        MDC.put("orderId", orderId);
        // Structured log automatically includes traceId, spanId, and orderId
    }
}
```

### Production Multi-Stage `Dockerfile`

```dockerfile
# Stage 1: Build with JDK 21
FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /workspace
COPY mvnw pom.xml ./
COPY .mvn .mvn
RUN ./mvnw dependency:go-offline -B
COPY src src
RUN ./mvnw package -DskipTests -B

# Stage 2: Minimal JRE 21 runtime, non-root user
FROM eclipse-temurin:21-jre-alpine
RUN addgroup -S app && adduser -S app -G app
USER app
WORKDIR /app
COPY --from=build /workspace/target/*.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75.0", "-XX:+UseG1GC", "-jar", "app.jar"]
```

---

## 5. Practice Labs & Spot the Bug

> [!exercise] Lab 1: Verify Actuator Metrics & Graceful Health Probes
> **Goal:** Inspect `/actuator/health` and `/actuator/prometheus` on a running Spring Boot service.
>
> <details>
> <summary>Step-by-Step Solution</summary>
>
> 1. Add `spring-boot-starter-actuator` and `micrometer-registry-prometheus` to `pom.xml`.
> 2. Expose `health,prometheus` in `management.endpoints.web.exposure.include`.
> 3. Run `curl -s http://localhost:8080/actuator/prometheus | grep hikaricp_connections` to see live pool metrics.
>
> </details>

> [!exercise] Spot the Bug: Why Does `MDC.put("orderId", id)` Leak Across Requests?
> ```java
> @GetMapping("/orders/{id}")
> public OrderResponse getOrder(@PathVariable String id) {
>     MDC.put("orderId", id);
>     return orderService.find(id); // Never calls MDC.remove("orderId")!
> }
> ```
>
> <details>
> <summary>Show Diagnosis & Fix</summary>
>
> **Bug:** On pooled platform threads (e.g. Tomcat worker threads), `MDC` is backed by a `ThreadLocal`. If `orderId` is not removed in a `finally` block (or via a `OncePerRequestFilter`), the next unrelated request reusing that thread inherits the stale `orderId`!
> **Fix:** Clear `MDC` in a `finally` block (`try (var ignored = MDC.putCloseable("orderId", id)) { ... }`) or inside a servlet `Filter`.
>
> </details>

---

> [!cheatsheet] Testing & Observability — Master Cheat Sheet
> ### 1. Testing Strategy
> - **Unit tests:** Pure JUnit 5 + constructor-injected fakes (no `@SpringBootTest`).
> - **Web slice:** `@WebMvcTest` + `MockMvc` for status codes, `@Valid`, and `ProblemDetail`.
> - **DB integration:** `@Testcontainers` + `@ServiceConnection` with real `postgres:16-alpine` (never H2 for Postgres SQL).
>
> ### 2. Observability & Container Checklist
> - [ ] Log structured single-line JSON to `stdout` with `traceId` / `spanId` via Micrometer Tracing
> - [ ] Always clean up `MDC` keys using `MDC.putCloseable(...)` or a `finally` block
> - [ ] Expose `/actuator/health/readiness`, `/actuator/health/liveness`, and `/actuator/prometheus`
> - [ ] Build containers with multi-stage `jdk` → `jre`, non-root `USER`, and `-XX:MaxRAMPercentage=75.0`

---

## Interview questions

> [!interview]
> **Why should you prefer Testcontainers with real PostgreSQL over an in-memory H2 database for repository integration tests?**  
> H2 emulates PostgreSQL imperfectly: it misses Postgres-specific SQL syntax (`ON CONFLICT`, `JSONB`, window functions, lock modes) and masks Flyway migration bugs. Testcontainers boots an actual `postgres:16-alpine` container in seconds and auto-wires it via Spring Boot's `@ServiceConnection`, ensuring tests match production behavior.

> [!interview]
> **How does SLF4J `MDC` work, and what bug occurs if you forget to clear it in a web service?**  
> `MDC` (Mapped Diagnostic Context) stores key-value pairs (like `orderId` or `traceId`) in a per-thread `ThreadLocal`. In a server that reuses worker threads across requests, forgetting to clear `MDC` in a `finally` block or `try-with-resources` (`MDC.putCloseable`) causes subsequent unrelated requests on that thread to log stale IDs from previous requests.

> [!interview]
> **Why use a multi-stage Dockerfile (`eclipse-temurin:21-jdk` → `eclipse-temurin:21-jre`) and a non-root user for Java services?**  
> Multi-stage builds exclude Maven/Gradle caches, source files, and compiler tools from the final image—cutting image size by hundreds of megabytes and reducing attack surface. Running as a non-root user limits blast radius if the application is compromised.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Testing & Observability Quiz](/practice/quiz/backend-java-testing-and-observability/).

<details>
<summary><strong>1. Which Spring Boot test annotation tests only the controller, Jackson, <code>@Valid</code>, and <code>@RestControllerAdvice</code> without booting the database?</strong></summary>

`@WebMvcTest(YourController.class)` with `MockMvc`.
</details>

<details>
<summary><strong>2. What does Spring Boot 3.1+'s <code>@ServiceConnection</code> annotation do on a Testcontainers field?</strong></summary>

It automatically configures `spring.datasource.url`, username, and password from the running container—no `@DynamicPropertySource` boilerplate needed.
</details>

<details>
<summary><strong>3. What happens if you call <code>MDC.put("userId", id)</code> without clearing it?</strong></summary>

When the pooled worker thread handles a later request, logs will still print the previous request's `userId`. Use `MDC.putCloseable` or a `finally` block.
</details>

<details>
<summary><strong>4. Which Micrometer / Actuator endpoint do Prometheus servers scrape for JVM, HikariCP, and HTTP latency metrics?</strong></summary>

`/actuator/prometheus`.
</details>

<details>
<summary><strong>5. Why should production Java containers use a JRE base image instead of a full JDK image?</strong></summary>

The JRE omits `javac` and development tools, shrinking the image size and reducing the CVE/attack surface.
</details>

<details>
<summary><strong>6. Where should a 12-factor containerized Spring Boot app write its logs?</strong></summary>

To `stdout` as single-line structured JSON so the container runtime / Kubernetes log collector ships them reliably.
</details>

---

## Further Reading & Sources

- [Spring Boot Reference: Testing & Testcontainers](https://docs.spring.io/spring-boot/reference/testing/testcontainers.html)
- [Micrometer Observability Documentation](https://docs.micrometer.io/micrometer/reference/)

---

## Next

Previous: [Persistence: JDBC, JPA and Connection Pools](../05-persistence-jdbc-jpa-and-connection-pools/README.md) · Next: [Capstone: A Small API in Java](../07-capstone-a-small-api-in-java/README.md) · Track overview: [Track: Java for Backend Engineers](../README.md)
