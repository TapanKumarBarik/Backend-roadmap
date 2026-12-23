# Classes, Interfaces and Generics

<!-- hero: hld -->
**Track 20: Java for Backend Engineers · Lesson 2 of 8** · Prerequisites: [Java for Backend Engineers: the JVM and the Language](../00-java-for-backend-engineers-the-jvm-and-the-language/README.md)

> [!sixty]
> 1. **Interfaces define behavioral contracts; classes and records hold state.** Spring services, repositories, and HTTP clients depend on interfaces (`PaymentGateway`, `OrderRepository`) so implementations can be swapped in tests and production.
> 2. **Java `record`s and `sealed` interfaces model domain data and closed state machines.** Sealed hierarchies + pattern-matching `switch` give compile-time exhaustiveness checking without fragile `if/else` chains.
> 3. **Generics enforce type safety at compile time and are erased at runtime.** Because of type erasure, `List<String>` and `List<Integer>` share one runtime class (`List`), so you cannot write `new T()` or `x instanceof List<String>`.
> 4. **PECS (`Producer Extends, Consumer Super`) governs flexible generic APIs.** Use `? extends T` when reading items out of a structure and `? super T` when writing items into a structure.
> 5. **Composition beats inheritance in backend services.** Favor small interfaces and constructor-injected collaborators over deep class hierarchies that couple business logic to base classes.

## Roadmap

Every clean Java codebase—from a Stripe-like payment adapter to a Spring Boot domain layer—relies on interfaces for decoupling, records for immutable payloads, and generics for reusable repositories and DTO wrappers.

After this lecture you will be able to:
- Design immutable domain DTOs with `record`s and model closed result/error states with `sealed` interfaces and pattern-matching `switch`.
- Decouple business logic from infrastructure using interfaces and constructor-based composition.
- Write generic classes and methods using bounded type parameters (`<T extends Comparable<T>>`) and wildcards (`? extends T`, `? super T`).
- Explain Java's generic type erasure and avoid its runtime pitfalls with Jackson JSON deserialization (`TypeReference<T>`) and `Class<T>` tokens.

> [!key]
> Use **interfaces** for capabilities and boundaries, **records + sealed types** for immutable data and domain outcomes, and **generics** for reusable containers—keeping business logic decoupled from frameworks.

---

## Why This Matters

In dynamic languages like Python or JavaScript, duck typing lets you pass anything with a `.send()` method until a typo explodes in production. In Java, the type system is your first line of defense *and* your dependency-injection wiring mechanism:
- **Interfaces** let your `OrderService` depend on a `PaymentClient` contract rather than `StripeHttpClient`, making unit tests instant and vendor swaps painless.
- **Records & Sealed Types** eliminate hundreds of lines of getter/setter/equals boilerplate and make impossible states unrepresentable at compile time.
- **Generics** power `List<Order>`, `Optional<User>`, `ResponseEntity<ApiPage<T>>`, and `JpaRepository<Order, UUID>`—and understanding **type erasure** explains why Jackson needs `new TypeReference<List<Order>>() {}` when deserializing JSON.

---

## 1. Architectural Mental Model: Contracts, Data Carriers, and Erasure

```mermaid
flowchart LR
    Service["OrderService<br/>(Business Logic)"] -->|depends on interface| Port["PaymentGateway<br/>(Interface Contract)"]
    Port <|.. Stripe["StripeGateway<br/>(Prod Adapter)"]
    Port <|.. Fake["InMemoryGateway<br/>(Test Double)"]
    Service -->|returns sealed result| Result["sealed PaymentResult"]
    Result --> Success["record Charged(txId, amount)"]
    Result --> Declined["record Declined(reason)"]
```

### Records, Sealed Hierarchies, and Exhaustive `switch`

In Java 21, you model closed domain outcomes with `sealed interface` + `record`s, and handle every case with pattern-matching `switch`:

```java
public sealed interface PaymentResult permits PaymentResult.Charged, PaymentResult.Declined {
    record Charged(String transactionId, long amountCents) implements PaymentResult {}
    record Declined(String reason, boolean retryable) implements PaymentResult {}
}

// Exhaustive switch: compiler errors if a new permitted subtype is added and unhandled
String formatOutcome(PaymentResult result) {
    return switch (result) {
        case PaymentResult.Charged(var txId, var cents) ->
            "Charged %d cents (tx=%s)".formatted(cents, txId);
        case PaymentResult.Declined(var reason, true) ->
            "Temporary decline (%s) — schedule retry".formatted(reason);
        case PaymentResult.Declined(var reason, false) ->
            "Permanent decline (%s) — notify customer".formatted(reason);
    };
}
```

> [!model]
> Think of an **interface** as a **wall electrical outlet** (a strict physical/behavioral contract) and a **record** as a **sealed shipping manifest** (immutable data once printed). Your service plugs into the outlet without caring whether the power comes from solar, nuclear, or a test generator.

> [!pitfall]
> **Type Erasure Trap with `Class<T>` and JSON Deserialization.** At runtime, `List<Order>.class` does not exist—only `List.class`. Calling `objectMapper.readValue(json, List.class)` deserializes a `List<LinkedHashMap>` instead of `List<Order>`, crashing later with `ClassCastException`! Always pass a `TypeReference<List<Order>>` (which captures the generic type in an anonymous subclass's bytecode metadata) or a dedicated wrapper record.

### How Type Erasure Works

```mermaid
flowchart LR
    Compile["Compile Time<br/>Box&lt;Order&gt; + Box&lt;User&gt;<br/>(Type-checked by javac)"] -->|Type Erasure| Runtime["Runtime Bytecode<br/>Single class Box&lt;Object&gt;<br/>+ compiler-inserted casts"]
```

- **Why Java did this:** Backward compatibility with pre-generics Java 1.4 bytecode.
- **What you cannot do:** `new T()`, `new T[10]`, `obj instanceof List<String>`, or overloading two methods whose erased signatures collide (`void save(List<String> a)` and `void save(List<Integer> b)`).
- **How frameworks work around it:** Pass a `Class<T>` token (e.g., `restClient.getForObject(url, Order.class)`) or `ParameterizedTypeReference<List<Order>>`.

---

## 2. Systematic Comparison Grids & Generics Reference

### Classes vs. Records vs. Interfaces vs. Enums

| Construct | Mutable State? | Inheritance | Primary Backend Use Case |
| :--- | :--- | :--- | :--- |
| **`class`** | Yes (unless fields are `final`) | Single `extends`, multiple `implements` | Stateful services, JPA entities, adapters |
| **`record`** | No (shallowly immutable `final` fields) | Implicitly `final`; can `implements` interfaces | API request/response DTOs, domain events, value objects |
| **`interface`** | No instance fields (`static final` constants only) | Multiple `extends`; `sealed` restricts implementers | Service boundaries, repository ports, strategy patterns |
| **`enum`** | Fixed singleton instances | Cannot `extends`; can `implements` interfaces | Status codes (`OrderStatus.PAID`), currencies, roles |

### Generic Wildcards: PECS (`Producer Extends, Consumer Super`)

| Signature | Meaning | Can Read As `T`? | Can Add `T`? | Example |
| :--- | :--- | :--- | :--- | :--- |
| `List<T>` | Exact invariant type `T` | Yes | Yes | `List<Order>` |
| `List<? extends T>` | **Producer** of `T` (covariant) | Yes | **No** (except `null`) | `double sumTotals(List<? extends Billable> items)` |
| `List<? super T>` | **Consumer** of `T` (contravariant) | Only as `Object` | Yes (`T` or subtype) | `void exportOrders(List<? super Order> dest)` |
| `List<?>` | Unbounded wildcard | Only as `Object` | **No** (except `null`) | `int countElements(List<?> items)` |

---

## 3. Production War Story Post-Mortem: Jackson `LinkedHashMap` `ClassCastException`

| Field | Incident Details |
| :--- | :--- |
| **Severity** | **SEV-1** (Catalog Cache Hydration Failure After Deploy) |
| **Detection / Resolution Time** | Detected in 4 minutes via `500` error spike / Resolved in 12 minutes |
| **Impact** | Every `/products` request failed with `ClassCastException: LinkedHashMap cannot be cast to ProductDto` |

### What Happened

An engineer wrote a generic Redis cache helper `<T> List<T> getList(String key, Class<T> elementType)` that called `objectMapper.readValue(json, List.class)` and cast the result to `(List<T>)`. Unit tests passed when mocking the cache, but in staging/prod with real Redis JSON, reading the list threw `ClassCastException` inside the controller loop.

```mermaid
sequenceDiagram
    autonumber
    participant App as ProductController
    participant Cache as RedisCacheHelper
    participant Jackson as ObjectMapper

    App->>Cache: getList("catalog", ProductDto.class)
    Cache->>Jackson: readValue(json, List.class)
    Note over Jackson: Type erased: no ProductDto info!<br/>Deserializes JSON objects as LinkedHashMap
    Jackson-->>Cache: List&lt;LinkedHashMap&gt;
    Cache-->>App: Unchecked cast (List&lt;T&gt;) succeeds silently!
    App->>App: for (ProductDto p : list) -> ClassCastException!
```

### Root Cause Analysis

1. **Unchecked Cast Hid Erasure:** Casting `(List<T>)` suppressed the compiler warning without converting the elements; at runtime `List<T>` is just `List`.
2. **Missing Generic Type Token:** Passing `List.class` gave Jackson zero knowledge of `ProductDto`.

### The Fix & Architectural Hardening

> [!IMPORTANT]
> **Never suppress unchecked casts on deserialized generic collections.** Construct an explicit `JavaType` via `objectMapper.getTypeFactory().constructCollectionType(List.class, elementType)` or accept a `TypeReference<List<T>>`.

- **Fixed helper:** `var listType = objectMapper.getTypeFactory().constructCollectionType(List.class, elementType); return objectMapper.readValue(json, listType);`
- **Hardening:** Enabled `-Xlint:unchecked` in Maven/Gradle compiler options to fail builds on unsafe raw-type casts.

---

## 4. Practical Implementation: Generic `ApiResponse<T>` & `Repository<T, ID>`

```java
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

// Generic immutable API envelope using a Java 21 record
public record ApiResponse<T>(T data, String error, Instant timestamp) {
    public static <T> ApiResponse<T> ok(T data) {
        return new ApiResponse<>(data, null, Instant.now());
    }

    public static <T> ApiResponse<T> fail(String error) {
        return new ApiResponse<>(null, error, Instant.now());
    }
}

// Generic repository contract with bounded ID type
public interface Repository<T, ID extends Comparable<ID>> {
    Optional<T> findById(ID id);
    T save(T entity);
}

// Domain record implementing an interface
public record Order(UUID id, String customerId, long totalCents) {}
```

---

## 5. Practice Labs & Spot the Bug

> [!exercise] Lab 1: Model an Exhaustive Payment Handler with `sealed` + `record`
> **Goal:** Replace a string-based `if/else` status check with a `sealed interface` and pattern-matching `switch`.
>
> <details>
> <summary>Step-by-Step Solution</summary>
>
> 1. Define `sealed interface RefundOutcome permits RefundOutcome.Issued, RefundOutcome.Rejected`.
> 2. Add `record Issued(String refundId, long cents) implements RefundOutcome {}` and `record Rejected(String code) implements RefundOutcome {}`.
> 3. Write a `switch (outcome)` returning HTTP status `200` for `Issued` and `422` for `Rejected`—notice the compiler enforces exhaustiveness with no `default` branch needed.
>
> </details>

> [!exercise] Spot the Bug: Why Does `copyAll` Fail to Compile?
> ```java
> void copyAll(List<Object> dest, List<Number> src) {
>     dest.addAll(src);
> }
> // Caller:
> List<Integer> ints = List.of(1, 2, 3);
> List<Object> objects = new ArrayList<>();
> copyAll(objects, ints); // Compile error!
> ```
>
> <details>
> <summary>Show Diagnosis & Fix</summary>
>
> **Bug:** Generics in Java are **invariant**—`List<Integer>` is *not* a subtype of `List<Number>`, even though `Integer` extends `Number`.
> **Fix:** Apply **PECS**: `src` produces items (`? extends Number`) and `dest` consumes items (`? super Number` or `? super T`):
> ```java
> <T> void copyAll(List<? super T> dest, List<? extends T> src) {
>     dest.addAll(src);
> }
> ```
>
> </details>

---

> [!cheatsheet] Classes, Interfaces & Generics — Master Cheat Sheet
> ### 1. Modeling & Boundaries
> - **`interface`:** Behavioral contract for DI, adapters, and testing (`PaymentGateway`, `Repository<T, ID>`).
> - **`record`:** Concise immutable DTO; **compact constructor** validates invariants (`if (cents < 0) throw ...`).
> - **`sealed` + `switch`:** Closed type hierarchies with compile-time exhaustiveness.
>
> ### 2. Generics & Erasure Checklist
> - [ ] Apply **PECS**: `? extends T` for producers (read), `? super T` for consumers (write)
> - [ ] Never cast raw `List` to `(List<T>)` after JSON deserialization; pass `TypeReference<T>` or `JavaType`
> - [ ] Enable `-Xlint:unchecked` in Maven/Gradle to catch unsafe generic casts at compile time
> - [ ] Prefer composition + constructor injection over deep class inheritance

---

## Interview questions

> [!interview]
> **Why is `List<Integer>` not a subtype of `List<Number>` in Java, and how do you write a method that accepts both?**  
> Java generics are **invariant** to preserve type safety: if `List<Integer>` were a `List<Number>`, you could insert a `Double` into an `Integer` list and cause a `ClassCastException` on read. To accept `List<Integer>`, `List<Double>`, or `List<Number>` for reading, use an upper-bounded wildcard: `List<? extends Number>` (covariant producer).

> [!interview]
> **What is generic type erasure, and how does it affect backend frameworks like Jackson or Spring?**  
> `javac` checks generic type parameters at compile time and then erases them to their bounds (`Object` or `T extends Foo`) in the `.class` bytecode. Consequently, `List<Order>` and `List<User>` are both `List` at runtime. Frameworks work around this by accepting `Class<T>` tokens or `TypeReference<T>` anonymous subclasses, which retain generic metadata in the class's signature attribute.

> [!interview]
> **When should you use a Java `record` versus a regular `class` in a Spring Boot service?**  
> Use `record`s for immutable data carriers—HTTP request/response DTOs, configuration properties (`@ConfigurationProperties`), and domain events—where value-based `equals`/`hashCode` and immutability are desirable. Use regular `class`es for stateful services, mutable builders, or JPA `@Entity` classes (which require a no-arg constructor and proxyable non-final fields/methods).

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Classes, Interfaces & Generics Quiz](/practice/quiz/backend-java-classes-interfaces-generics/).

<details>
<summary><strong>1. Can a Java <code>record</code> implement an <code>interface</code>?</strong></summary>

Yes. A `record` cannot `extends` another class (it implicitly extends `java.lang.Record`), but it can `implements` one or more interfaces.
</details>

<details>
<summary><strong>2. What does <code>sealed interface Result permits Success, Failure</code> guarantee?</strong></summary>

Only `Success` and `Failure` can implement `Result`, allowing `switch` expressions to verify exhaustiveness at compile time.
</details>

<details>
<summary><strong>3. What does PECS stand for in Java generics?</strong></summary>

**Producer Extends, Consumer Super**: use `? extends T` when reading `T` values out, and `? super T` when writing `T` values in.
</details>

<details>
<summary><strong>4. Why does <code>if (obj instanceof List&lt;String&gt;)</code> fail to compile?</strong></summary>

Because generic type arguments are erased at runtime; the JVM only knows `obj instanceof List<?>`.
</details>

<details>
<summary><strong>5. How do you deserialize a JSON array into <code>List&lt;Order&gt;</code> safely with Jackson?</strong></summary>

Pass `new TypeReference<List<Order>>() {}` (or `constructCollectionType(List.class, Order.class)`) instead of raw `List.class`.
</details>

<details>
<summary><strong>6. Why should business services depend on interfaces rather than concrete HTTP/DB classes?</strong></summary>

Dependence on interfaces decouples domain logic from infrastructure, enabling fast in-memory unit tests and swapping implementations without touching callers.
</details>

---

## Further Reading & Sources

- [Oracle Java Language Updates: Records & Sealed Classes](https://docs.oracle.com/en/java/javase/21/language/records.html)
- [JEP 441: Pattern Matching for switch](https://openjdk.org/jeps/441)
- [Effective Java (3rd Ed.) — Item 26–33: Generics & PECS](https://www.oreilly.com/library/view/effective-java-3rd/9780134686097/)

---

## Next

Previous: [Java for Backend Engineers: the JVM and the Language](../00-java-for-backend-engineers-the-jvm-and-the-language/README.md) · Next: [Collections and Streams](../02-collections-and-streams/README.md) · Track overview: [Track: Java for Backend Engineers](../README.md)
