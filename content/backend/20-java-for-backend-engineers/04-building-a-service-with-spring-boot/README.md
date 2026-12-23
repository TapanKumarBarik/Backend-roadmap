# Building a Service with Spring Boot

<!-- hero: hld -->
**Track 20: Java for Backend Engineers · Lesson 5 of 8** · Prerequisites: [Concurrency: Threads, Executors and Virtual Threads](../03-concurrency-threads-executors-and-virtual-threads/README.md)

> [!sixty]
> 1. **Spring Boot wires your object graph via an Inversion of Control (IoC) container.** `@RestController`, `@Service`, and `@Repository` beans are singletons by default; always use **constructor injection** (not `@Autowired` field injection) so dependencies are `final` and unit-testable without Spring.
> 2. **Spring Boot is convention + auto-configuration, not magic.** Starters (`spring-boot-starter-web`) pull in Tomcat, Jackson, and validation, and `@Conditional` beans configure themselves from `application.yml` and environment variables.
> 3. **Typed `@ConfigurationProperties` records beat scattered `@Value` strings.** Binding config to a `@Validated` Java `record` catches missing or malformed env vars at startup instead of failing mid-request.
> 4. **Bean Validation (`@Valid`) + `@RestControllerAdvice` centralize API error contracts.** Validate DTOs at the HTTP boundary and map exceptions to RFC 9457 `ProblemDetail` responses in one global handler.
> 5. **Spring singletons must be stateless.** Storing per-request user data in a controller or service field creates cross-request data leaks under concurrent traffic.

## Roadmap

Spring Boot powers the majority of production Java microservices. Knowing *how* its IoC container, auto-configuration, profiles, validation, and global exception handling fit together turns "annotation magic" into predictable backend engineering.

After this lecture you will be able to:
- Structure a Spring Boot 3+ REST service across Controller → Service → Repository layers using **constructor injection**.
- Manage environment-specific configuration safely with `application.yml`, Spring profiles (`dev`, `prod`), and `@ConfigurationProperties` records.
- Validate incoming JSON payloads with Jakarta Bean Validation (`@Valid`, `@NotBlank`, `@Positive`) and return consistent RFC 9457 `ProblemDetail` errors via `@RestControllerAdvice`.
- Configure production HTTP timeouts, graceful shutdown (`server.shutdown=graceful`), and virtual threads (`spring.threads.virtual.enabled=true`).

> [!key]
> Keep Spring controllers **thin** (HTTP routing, `@Valid` input validation, status codes), keep services **stateless** with constructor-injected dependencies, and handle all error translation in one `@RestControllerAdvice`.

---

## Why This Matters

A Spring Boot app can be bootstrapped in 30 seconds on `start.spring.io`, which makes it deceptively easy to ship subtle production bugs:
- **Field injection (`@Autowired` on fields)** hides circular dependencies and forces you to boot the entire Spring context just to unit-test a `Service` class.
- **Missing `@Valid` or global error handling** leaks raw Java stack traces or `500 Internal Server Error`s to clients when someone sends `quantity: -5`.
- **Stateful singleton beans** corrupt one user's request with another user's data under concurrent load.

---

## 1. Architectural Mental Model: Request Lifecycle & IoC Container

```mermaid
flowchart LR
    Client["HTTP Client"] --> Tomcat["Embedded Tomcat<br/>(Virtual / Platform Threads)"]
    Tomcat --> Filter["Security / Logging Filters"]
    Filter --> Dispatcher["DispatcherServlet"]
    Dispatcher -->|Jackson + @Valid| Controller["@RestController<br/>(OrderController)"]
    Controller --> Service["@Service<br/>(OrderService - Stateless Singleton)"]
    Service --> Repo["@Repository<br/>(OrderRepository)"]
    Controller -.->|On Exception| Advice["@RestControllerAdvice<br/>(ProblemDetail JSON)"]
```

1. **Startup (IoC Container):** Spring Boot scans your package (`@SpringBootApplication`), instantiates `@Repository` → `@Service` → `@RestController` beans in dependency order, and binds `@ConfigurationProperties`.
2. **Request dispatch:** `DispatcherServlet` routes `POST /api/orders` to `OrderController`, Jackson deserializes JSON into a `CreateOrderRequest` record, and `@Valid` validates constraints *before* your method body runs.
3. **Exception translation:** If validation fails (`MethodArgumentNotValidException`) or a domain exception is thrown (`OrderNotFoundException`), `@RestControllerAdvice` intercepts it and returns a clean `400`/`404` `ProblemDetail` JSON payload.

> [!model]
> Think of the Spring IoC container like a **film studio's stage crew before filming starts**: instead of actors building their own cameras and microphones (calling `new StripeClient()` inside `OrderService`), the crew assembles every piece of gear once at startup and hands each actor their exact props via their constructor.

> [!pitfall]
> **Storing mutable per-request state in a `@Service` or `@RestController` field.** By default, every Spring bean has `singleton` scope—one shared instance serves *all* concurrent HTTP requests! Putting `private String currentUserId;` on a `@Service` causes race conditions where User A sees User B's data. Keep beans stateless; pass request context via method parameters.

---

## 2. Systematic Comparison Grids & Configuration Reference

### Dependency Injection Styles

| Style | Example | Verdict |
| :--- | :--- | :--- |
| **Constructor Injection** (Recommended) | `public OrderService(OrderRepo repo) { this.repo = repo; }` | **Best:** `final` fields, explicit dependencies, zero-Spring unit tests (`new OrderService(fakeRepo)`), fails fast on cycles |
| **Field Injection** | `@Autowired private OrderRepo repo;` | **Avoid:** hides dependencies, cannot make fields `final`, requires reflection/Spring in unit tests |
| **Setter Injection** | `@Autowired public void setRepo(...)` | **Rare:** only for truly optional mutable dependencies |

### Spring Boot Configuration Precedence (Highest Wins)

| Priority | Source | Typical Use |
| :--- | :--- | :--- |
| 1 (Highest) | Command-line args (`--server.port=9090`) | One-off overrides |
| 2 | OS Environment Variables (`SPRING_DATASOURCE_URL`, `PAYMENTS_API_KEY`) | Kubernetes Secrets / Docker env vars |
| 3 | Profile-specific file (`application-prod.yml`) | Environment-tuned pool sizes, log levels |
| 4 (Lowest) | Base `application.yml` | Safe local defaults |

---

## 3. Production War Story Post-Mortem: The Missing Graceful Shutdown & Profile Leak

| Field | Incident Details |
| :--- | :--- |
| **Severity** | **SEV-1** (502 Errors on Every Kubernetes Rolling Deploy) |
| **Detection / Resolution Time** | Detected in 3 minutes during deploy / Resolved in 10 minutes |
| **Impact** | ~0.5% of in-flight checkout POSTs failed with `502 Bad Gateway` on every rollout |

### What Happened

Every time the team deployed a new version of `orders-api` to Kubernetes, Prometheus alerted on `502 Bad Gateway` spikes from the Ingress controller. Even though Kubernetes sent `SIGTERM` before removing the pod, Spring Boot immediately killed Tomcat and closed its database pool while 400 ms checkout requests were still mid-execution.

```mermaid
sequenceDiagram
    autonumber
    participant ALB as Ingress / ALB
    participant Pod as Spring Boot Pod (default shutdown=immediate)
    participant DB as PostgreSQL

    ALB->>Pod: POST /api/orders (in-flight, needs 300ms)
    Note over Pod: K8s sends SIGTERM for rolling update
    Pod->>Pod: Immediately stops Tomcat & closes HikariCP!
    Pod--xALB: Connection reset -> 502 Bad Gateway!
```

### Root Cause Analysis

1. **Immediate Shutdown Default (older config) / Short Drain Window:** Without `server.shutdown: graceful` and `spring.lifecycle.timeout-per-shutdown-phase: 30s`, `SIGTERM` tore down the web server while requests were mid-flight.
2. **Readiness Probe Lag:** Kubernetes EndpointSlice removal takes a few seconds to propagate to Ingress/kube-proxy; `preStop: sleep 5` was also missing.

### The Fix & Architectural Hardening

> [!IMPORTANT]
> **Production Spring Boot Shutdown Rule:** Always configure `server.shutdown: graceful`, set `spring.lifecycle.timeout-per-shutdown-phase: 30s`, and expose `/actuator/health/readiness` for Kubernetes probes.

```yaml
server:
  shutdown: graceful
spring:
  lifecycle:
    timeout-per-shutdown-phase: 30s
  threads:
    virtual:
      enabled: true
```

---

## 4. Practical Example: Clean Controller, Service, Validation & `ProblemDetail`

```java
// 1. Typed, validated configuration record
@ConfigurationProperties(prefix = "payments")
@Validated
public record PaymentsProperties(
    @NotBlank String baseUrl,
    @Positive int timeoutMs
) {}

// 2. Request DTO with Jakarta Bean Validation
public record CreateOrderRequest(
    @NotBlank String customerId,
    @Positive long amountCents
) {}

// 3. Thin REST Controller with Constructor Injection
@RestController
@RequestMapping("/api/orders")
public class OrderController {
    private final OrderService orderService;

    public OrderController(OrderService orderService) {
        this.orderService = orderService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public OrderResponse create(@Valid @RequestBody CreateOrderRequest req) {
        return orderService.createOrder(req.customerId(), req.amountCents());
    }
}

// 4. Global RFC 9457 ProblemDetail Error Handler
@RestControllerAdvice
public class GlobalExceptionHandler {
    @ExceptionHandler(OrderNotFoundException.class)
    public ProblemDetail handleNotFound(OrderNotFoundException ex) {
        var problem = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, ex.getMessage());
        problem.setTitle("Order Not Found");
        return problem;
    }
}
```

---

## 5. Practice Labs & Spot the Bug

> [!exercise] Lab 1: Run a Spring Boot Profile & Verify Config Precedence
> **Goal:** Override `server.port` and `payments.timeout-ms` using environment variables without editing `application.yml`.
>
> <details>
> <summary>Step-by-Step Solution</summary>
>
> 1. Run with `PAYMENTS_TIMEOUT_MS=1500 SERVER_PORT=8081 ./mvnw spring-boot:run -Dspring-boot.run.profiles=dev`.
> 2. Spring Boot's relaxed binding automatically maps `PAYMENTS_TIMEOUT_MS` → `payments.timeout-ms` in `PaymentsProperties`.
> 3. Verify with `curl -i http://localhost:8081/actuator/health`.
>
> </details>

> [!exercise] Spot the Bug: Why Does User A Occasionally See User B's Discount?
> ```java
> @Service
> public class PricingService {
>     private String lastAppliedPromoCode; // Shared across all requests!
>
>     public long calculateTotal(long subtotal, String promoCode) {
>         this.lastAppliedPromoCode = promoCode;
>         return applyDiscount(subtotal, this.lastAppliedPromoCode);
>     }
> }
> ```
>
> <details>
> <summary>Show Diagnosis & Fix</summary>
>
> **Bug:** `@Service` beans are singletons shared by all concurrent request threads. Mutating `this.lastAppliedPromoCode` creates a race condition where Thread A overwrites `lastAppliedPromoCode` before Thread B reads it.
> **Fix:** Remove the instance field completely and pass `promoCode` as a local parameter/variable.
>
> </details>

---

> [!cheatsheet] Building a Service with Spring Boot — Master Cheat Sheet
> ### 1. Core Annotations & Layering
> - **`@RestController`:** HTTP routing, `@Valid` DTO binding, status codes.
> - **`@Service`:** Stateless business logic; **constructor injection** with `final` fields.
> - **`@RestControllerAdvice`:** Central `@ExceptionHandler` returning RFC 9457 `ProblemDetail`.
>
> ### 2. Production Readiness Checklist
> - [ ] Use constructor injection everywhere (never `@Autowired` on fields)
> - [ ] Bind config to `@ConfigurationProperties` records with `@Validated`
> - [ ] Enable `server.shutdown: graceful` and Kubernetes readiness/liveness probes via Actuator
> - [ ] Keep all `@Service` and `@RestController` beans 100% stateless

---

## Interview questions

> [!interview]
> **Why does the Spring team recommend constructor injection over `@Autowired` field injection?**  
> Constructor injection lets dependencies be `final` (immutable), guarantees a bean can never be constructed in a half-initialized state, exposes circular dependencies immediately at startup, and lets you instantiate and unit-test services with `new OrderService(fakeRepo)` without booting the Spring container.

> [!interview]
> **What happens when you store a user's `tenantId` in a field on a `@Service` class in Spring Boot?**  
> Spring beans default to `singleton` scope (one instance per application context). Storing per-request state in an instance field causes a race condition across concurrent HTTP threads, leaking one tenant's data into another user's request. Keep services stateless and pass request data via method arguments.

> [!interview]
> **How does `@RestControllerAdvice` improve API error handling compared to `try/catch` in every controller?**  
> `@RestControllerAdvice` acts as a global interceptor across all `@RestController`s, translating validation failures (`MethodArgumentNotValidException`) and domain exceptions into consistent RFC 9457 `ProblemDetail` JSON responses with appropriate HTTP status codes, without duplicating `try/catch` boilerplate or leaking stack traces.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Spring Boot Service Quiz](/practice/quiz/backend-java-spring-boot-service/).

<details>
<summary><strong>1. What is the default bean scope in Spring Boot?</strong></summary>

`singleton`—one shared instance per Spring application context.
</details>

<details>
<summary><strong>2. Why is `@ConfigurationProperties` on a validated `record` preferred over `@Value`?</strong></summary>

It groups related config cleanly, supports type-safe binding, and validates required properties at startup with `@Validated` before traffic arrives.
</details>

<details>
<summary><strong>3. What annotation triggers Jakarta Bean Validation on a `@RequestBody` parameter?</strong></summary>

`@Valid` (e.g., `public OrderResponse create(@Valid @RequestBody CreateOrderRequest req)`).
</details>

<details>
<summary><strong>4. Which standard Spring Boot 3 class formats HTTP errors according to RFC 9457?</strong></summary>

`org.springframework.http.ProblemDetail`.
</details>

<details>
<summary><strong>5. What does `server.shutdown: graceful` do when Kubernetes sends `SIGTERM`?</strong></summary>

It stops accepting new requests while allowing in-flight requests up to `spring.lifecycle.timeout-per-shutdown-phase` to finish before closing the server.
</details>

<details>
<summary><strong>6. In Spring Boot's property precedence, which wins: `application.yml` or an OS environment variable like `SERVER_PORT`?</strong></summary>

The OS environment variable (`SERVER_PORT`) overrides `application.yml` and profile-specific YAML files.
</details>

---

## Further Reading & Sources

- [Spring Boot Reference Documentation](https://docs.spring.io/spring-boot/reference/)
- [Spring Framework: ProblemDetail (RFC 9457)](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html)

---

## Next

Previous: [Concurrency: Threads, Executors and Virtual Threads](../03-concurrency-threads-executors-and-virtual-threads/README.md) · Next: [Persistence: JDBC, JPA and Connection Pools](../05-persistence-jdbc-jpa-and-connection-pools/README.md) · Track overview: [Track: Java for Backend Engineers](../README.md)
