# Java for Backend Engineers: the JVM and the Language

<!-- hero: hld -->
**Track 20: Java for Backend Engineers · Lesson 1 of 8** · Prerequisites: Basic programming experience in any language (Python, TypeScript, or Go), terminal familiarity (`curl`, `docker`), and HTTP fundamentals (`/notes/backend/01-request-response-fundamentals/00-system-overview-and-request-flow/`)

> [!sixty]
> 1. **Java compiles to platform-independent bytecode, not machine code.** `javac` compiles `.java` source files into `.class` bytecode; the JVM loads, verifies, interprets, and JIT-compiles hot paths into native CPU instructions at runtime.
> 2. **Cold start vs. steady-state throughput is the core JVM tradeoff.** Warmed-up HotSpot C2 JIT code rivals C++ in throughput, while class loading and JIT compilation make cold starts slower than Go or native binaries unless mitigated by AppCDS or GraalVM.
> 3. **Garbage Collection (G1GC, ZGC) trades memory headroom for pause-free latency.** Sizing heap (`-Xms`/`-Xmx`) too tightly causes GC thrashing; in containers, modern JVMs (`UseContainerSupport`) read cgroup limits automatically.
> 4. **Maven (`pom.xml`) and Gradle (`build.gradle`) own the build, dependency graph, and fat JAR.** Every Spring Boot or Micronaut service ships as an executable uber-JAR (or layered OCI image) built reproducibly via the Maven/Gradle wrapper (`./mvnw`, `./gradlew`).
> 5. **Java 21 LTS is a modern, expressive backend language.** Records, `var` local type inference, text blocks, switch expressions, and `java.net.http.HttpClient` eliminate legacy boilerplate while keeping static type safety.

## Roadmap

Every Java backend outage—from `OutOfMemoryError: Java heap space` inside a Kubernetes pod to 4-second GC stop-the-world pauses during traffic spikes—traces back to how the JVM loads, compiles, and manages memory for your code.

After this lecture you will be able to:
- Trace how `.java` source becomes `.class` bytecode and gets executed by the JVM interpreter and HotSpot JIT compiler.
- Configure JVM heap limits (`-Xms`, `-Xmx`, `-XX:MaxRAMPercentage`) and select between G1GC and ZGC for container workloads.
- Structure a backend project using Maven (`pom.xml`) or Gradle (`build.gradle`) with wrappers (`./mvnw`, `./gradlew`) for reproducible builds.
- Write and run a minimal Java 21 HTTP service using `com.sun.net.httpserver.HttpServer`, `record` DTOs, and `java.net.http.HttpClient`.

> [!key]
> Treat the JVM as a **managed runtime engine** rather than a simple interpreter: your backend's latency, memory footprint, and startup time are governed as much by JIT warmup, GC ergonomics, and container cgroup limits as by your Java code.

---

## Why This Matters

If you are coming from Python, Node.js, or Go, Java can feel weirdly ceremonial at first: why do you need a `pom.xml`, a `public static void main`, a `target/` directory, and `-Xmx` flags just to return `{"status": "ok"}` on port `8080`?

That ceremony buys you three things that explain why Java still runs a huge share of high-throughput financial, e-commerce, and distributed systems backends:
1. **Runtime adaptive optimization (JIT):** Unlike ahead-of-time compilers that guess which branches are hot, the JVM profiles live production traffic and recompiles hot methods with aggressive inlining and escape analysis.
2. **Battle-tested memory management:** Instead of manual `free()` or single-threaded event-loop heaps, G1GC and generational ZGC reclaim gigabytes of short-lived request objects with sub-millisecond to single-digit-millisecond pauses.
3. **Predictable dependency & ABI stability:** Strong static typing plus a unified bytecode format means libraries compiled years ago still link cleanly on Java 21 LTS.

---

## 1. Architectural Mental Model: How Code Runs on the JVM

When you run a Java backend service, three distinct stages transform human-readable source code into native CPU execution:

```mermaid
flowchart LR
    Src["OrderService.java<br/>(Source Code)"] -->|javac| Bytecode["OrderService.class<br/>(JVM Bytecode)"]
    Bytecode -->|ClassLoader| Mem["JVM Runtime<br/>(Heap + Metaspace + Stacks)"]
    Mem -->|Interpreter| Cold["Cold Execution<br/>(Profiling Counters)"]
    Cold -->|HotSpot C1/C2 JIT| Native["Optimized Native Machine Code"]
```

1. **Compile time (`javac`):** Checks types, generics, and syntax, emitting stack-based bytecode in `.class` files (packaged into `.jar` archives). Bytecode is identical across Linux, macOS, and Windows.
2. **Class loading & verification:** The JVM's ClassLoader loads `.class` bytes into **Metaspace** (native memory, not Java heap), verifies bytecode safety (no stack overflow/underflow or illegal casts), and initializes static fields.
3. **Interpreted + JIT execution (Tiered Compilation):** Methods start in the **interpreter** while the JVM counts invocations and loop back-edges. Hot methods are compiled by **C1** (fast, light optimization) and then **C2** (aggressive inlining, dead-code elimination, loop unrolling) into native x86_64/ARM64 machine code stored in the **Code Cache**.

> [!model]
> Think of the JVM like a **customs-cleared shipping hub with an on-site machine shop**: `javac` packs your goods into standardized shipping containers (`.class` bytecode) that fit any port (OS/CPU). When a container arrives, the interpreter unpacks it immediately, and if the same route runs thousands of times a minute, the JIT machine shop builds a dedicated high-speed conveyor belt (native machine code) just for that route.

> [!pitfall]
> **Benchmarking cold JVM code or sizing `-Xmx` without container headroom.** Running a 2-second microbenchmark measures the interpreter, not C2 JIT steady state. Equally dangerous in Docker/Kubernetes: setting `-Xmx` equal to the container memory limit (`1Gi`) leaves zero room for **Metaspace**, thread stacks (`-Xss`, ~1 MB per platform thread), direct byte buffers, and GC overhead—triggering an instant Linux kernel **OOMKill (exit code 137)**.

### JVM Memory Regions at a Glance

```mermaid
flowchart TD
    Container["Container Memory Limit (e.g. 1024 MiB)"] --> Heap["Java Heap (-Xmx / MaxRAMPercentage)<br/>Objects, Arrays, Request DTOs"]
    Container --> NonHeap["Off-Heap / Native Memory<br/>Metaspace, Code Cache, Thread Stacks, Direct Buffers"]
    Heap --> Young["Young Gen (Eden + Survivor)<br/>Short-lived per-request allocations"]
    Heap --> Old["Old Gen<br/>Long-lived caches, connection pools, Spring singletons"]
```

- **Heap (`-Xms` / `-Xmx`):** Where `new` objects live. Most backend objects (JSON payloads, `List`s, `String`s) die in Young Gen within milliseconds before the request finishes.
- **Metaspace:** Stores loaded class metadata. Grows dynamically in native memory (bounded via `-XX:MaxMetaspaceSize` if needed).
- **Thread Stacks (`-Xss`):** Each platform thread reserves ~1 MB of native memory for call frames and local variables. 500 platform threads = ~500 MB off-heap!

---

## 2. Systematic Comparison Grids & Toolchain Reference

### JVM Garbage Collectors Comparison Matrix

| Collector | Flag (Java 21) | Target Workload | Typical Pause Time | Memory Overhead |
| :--- | :--- | :--- | :--- | :--- |
| **G1GC** (Default) | `-XX:+UseG1GC` | General-purpose microservices, balanced throughput & latency | 10–100 ms (`-XX:MaxGCPauseMillis=200`) | Low–Moderate (~10–15% heap) |
| **Generational ZGC** | `-XX:+UseZGC -XX:+ZGenerational` | Ultra-low-latency APIs, large heaps (8 GB–TB) | < 1 ms (sub-millisecond) | Higher (~15–20% heap + colored pointers) |
| **Serial GC** | `-XX:+UseSerialGC` | Tiny CLI tools, single-core containers (< 512 MB) | Proportional to live heap | Minimal |
| **Parallel GC** | `-XX:+UseParallelGC` | Offline batch jobs, ETL pipelines maximizing throughput | Hundreds of ms–seconds | Very low |

### Build Tools: Maven vs. Gradle

| Dimension | Apache Maven (`pom.xml`) | Gradle (`build.gradle` / `.kts`) |
| :--- | :--- | :--- |
| **Configuration style** | Declarative XML (`pom.xml`) | Groovy or Kotlin DSL (`build.gradle.kts`) |
| **Standardization** | Strict lifecycle (`compile` → `test` → `package`) | Flexible DAG of tasks + incremental build cache |
| **Incremental builds** | Rebuilds modules unless configured with mvnd | Fast incremental compilation & remote build cache |
| **Wrapper script** | `./mvnw` (pins Maven version in repo) | `./gradlew` (pins Gradle version in repo) |
| **When to pick** | Enterprise teams wanting uniform, predictable builds | Multi-module monorepos needing fast incremental builds |

### Essential JVM & Build CLI Reference

| Command | Purpose |
| :--- | :--- |
| `java -version` | Verify active JDK distribution and version (e.g., Temurin 21 LTS) |
| `javac Main.java && java Main` | Compile `.java` to `.class` and run directly (or `java Main.java` for single-file launch) |
| `./mvnw test` / `./gradlew test` | Run unit tests using the pinned build tool wrapper |
| `./mvnw package` / `./gradlew bootJar` | Package compiled classes + dependencies into an executable JAR |
| `java -XX:MaxRAMPercentage=75.0 -jar app.jar` | Run in a container allocating 75% of cgroup RAM to heap, leaving 25% for off-heap |
| `java -XX:+PrintFlagsFinal -version \| grep MaxHeapSize` | Inspect exact ergonomics the JVM calculated for the current host/container |

---

## 3. Production War Story Post-Mortem: Container OOMKill (Exit Code 137)

| Field | Incident Details |
| :--- | :--- |
| **Severity** | **SEV-1** (Payment Gateway Pod CrashLoopBackOff) |
| **Detection / Resolution Time** | Detected in 2 minutes via Kubernetes pod restart alerts / Resolved in 18 minutes |
| **Impact** | 100% of pods in `payments-api` entered `CrashLoopBackOff` during peak checkout load |

### What Happened

A team migrated a Java 21 service to Kubernetes with a container memory limit of `1024Mi`. Attempting to "give Java all available memory," they set `-Xms1024m -Xmx1024m` in the entrypoint. Under moderate traffic, Kubernetes killed the pods with `OOMKilled` (`exit code 137`), even though JVM heap metrics showed only 620 MB used!

```mermaid
sequenceDiagram
    autonumber
    participant K8s as Kubernetes (cgroup limit: 1024Mi)
    participant JVM as JVM Process (-Xmx1024m)
    participant Kernel as Linux Kernel OOM Killer

    JVM->>K8s: Reserves 1024Mi Java Heap
    Note over JVM: Traffic arrives: 200 Tomcat threads (~200Mi stacks)<br/>+ Metaspace (140Mi) + Code Cache (80Mi)
    JVM->>Kernel: Total RSS hits 1025Mi (> 1024Mi cgroup limit)
    Kernel-->>K8s: SIGKILL (Exit Code 137 - OOMKilled)
```

### Root Cause Analysis

1. **Heap != Total Process Memory:** `-Xmx1024m` caps only the **Java Heap**, not the entire Linux process RSS.
2. **Off-Heap Growth Under Load:** As Tomcat spawned 200 worker threads (`~1 MiB` stack each = `200 MiB`), Metaspace loaded Spring/Jackson classes (`140 MiB`), and Netty/NIO allocated direct buffers, total RSS exceeded `1024 MiB`.
3. **No Heap Error Logged:** Because the Java heap itself wasn't full, the JVM never threw `OutOfMemoryError`—the Linux kernel simply killed the container.

### The Fix & Architectural Hardening

> [!IMPORTANT]
> **Container Sizing Rule:** Never set `-Xmx` to 100% of the container memory limit. Use `-XX:MaxRAMPercentage=75.0` (or cap `-Xmx` at 65–75% of container RAM) so Metaspace, thread stacks, Code Cache, and native buffers fit safely inside the cgroup limit.

- **Updated JVM flags:** `java -XX:MaxRAMPercentage=75.0 -XX:+UseG1GC -jar payments-api.jar`
- **Observability added:** Exposed `jvm_memory_used_bytes{area="nonheap"}` and `container_memory_working_set_bytes` side by side on Grafana.

---

## 4. Practical Java 21 Service: Zero-Framework HTTP Server & Client

Before reaching for Spring Boot (Lesson 04), every Java backend engineer should know how to build and run a minimal HTTP service using only the JDK standard library (`java.net.http` + `com.sun.net.httpserver`).

```java
// HealthServer.java — compile & run directly with: java HealthServer.java
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.concurrent.Executors;

public class HealthServer {
    // Java 21 record: immutable DTO with constructor, getters, equals, hashCode, toString
    record HealthResponse(String status, String timestamp) {
        String toJson() {
            return """
                {"status":"%s","timestamp":"%s"}"""
                .formatted(status, timestamp);
        }
    }

    public static void main(String[] args) throws IOException {
        var port = Integer.parseInt(System.getenv().getOrDefault("PORT", "8080"));
        var server = HttpServer.create(new InetSocketAddress("0.0.0.0", port), 0);

        server.createContext("/health", exchange -> {
            if (!"GET".equals(exchange.getRequestMethod())) {
                exchange.sendResponseHeaders(405, -1);
                exchange.close();
                return;
            }
            var body = new HealthResponse("ok", Instant.now().toString())
                .toJson()
                .getBytes(StandardCharsets.UTF_8);

            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, body.length);
            try (var os = exchange.getResponseBody()) {
                os.write(body);
            }
        });

        server.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
        server.start();
        System.out.println("Listening on 0.0.0.0:" + port);
    }
}
```

### Standard Maven `pom.xml` Skeleton

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <groupId>com.example</groupId>
  <artifactId>orders-api</artifactId>
  <version>1.0.0</version>

  <properties>
    <maven.compiler.release>21</maven.compiler.release>
    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
  </properties>

  <dependencies>
    <dependency>
      <groupId>org.junit.jupiter</groupId>
      <artifactId>junit-jupiter</artifactId>
      <version>5.11.0</version>
      <scope>test</scope>
    </dependency>
  </dependencies>
</project>
```

---

## 5. Practice Labs & Spot the Bug

> [!exercise] Lab 1: Run a Single-File Java 21 HTTP Service and Inspect JVM Memory
> **Goal:** Launch `HealthServer.java` with explicit container-safe memory flags, verify `/health`, and inspect the active GC.
>
> <details>
> <summary>Step-by-Step Solution</summary>
>
> 1. Save `HealthServer.java` and launch with G1GC logging:
>    ```bash
>    java -Xms128m -Xmx256m -Xlog:gc*:stdout:time HealthServer.java
>    ```
> 2. In a second terminal, hit the endpoint:
>    ```bash
>    curl -i http://localhost:8080/health
>    ```
> 3. **Expected Output:** `HTTP/1.1 200 OK` with `{"status":"ok","timestamp":"..."}`.
>
> </details>

> [!exercise] Spot the Bug: Why Does This Dockerfile Crash Under Load?
> ```dockerfile
> FROM eclipse-temurin:21-jre
> COPY target/app.jar /app/app.jar
> # Container memory limit in Kubernetes: 512Mi
> ENTRYPOINT ["java", "-Xms512m", "-Xmx512m", "-jar", "/app/app.jar"]
> ```
>
> <details>
> <summary>Show Diagnosis & Fix</summary>
>
> **Bug:** Setting `-Xmx512m` inside a `512Mi` container allocates 100% of the cgroup memory limit to the Java Heap alone, leaving zero headroom for Metaspace, thread stacks, Code Cache, and direct buffers. Under load, the Linux kernel OOM-kills the container with exit code `137`.
> **Fix:** Replace `-Xms512m -Xmx512m` with `-XX:MaxRAMPercentage=75.0` (or `-Xmx350m`).
>
> </details>

---

> [!cheatsheet] The JVM & Java Toolchain — Master Cheat Sheet
> ### 1. Execution & Memory Model
> - **Pipeline:** `.java` → `javac` → `.class` bytecode → ClassLoader (Metaspace) → Interpreter → HotSpot C1/C2 JIT (Code Cache).
> - **Heap vs. Off-Heap:** `-Xmx` bounds only Java objects; Metaspace, thread stacks (`-Xss`), Code Cache, and Direct Buffers live in native memory.
>
> ### 2. Container & GC Checklist
> - [ ] Pin an LTS JDK (`21` or `17`) in CI, Dockerfiles, and `<maven.compiler.release>`
> - [ ] Use `-XX:MaxRAMPercentage=75.0` instead of hardcoding `-Xmx` to 100% of container RAM
> - [ ] Default to **G1GC** (`-XX:+UseG1GC`); evaluate **Generational ZGC** (`-XX:+UseZGC -XX:+ZGenerational`) for sub-ms pause targets
> - [ ] Always commit and run `./mvnw` or `./gradlew` rather than relying on a globally installed Maven/Gradle

---

## Interview questions

> [!interview]
> **How does the JVM achieve near-C++ steady-state throughput if Java compiles to bytecode instead of native machine code?**  
> The JVM uses tiered compilation: methods start in the bytecode interpreter while the runtime profiles call counts, branch frequencies, and type distributions. Hot methods are compiled by C1 and then C2 JIT compilers into native machine code with profile-guided optimizations like speculative devirtualization, aggressive inlining, and escape analysis (eliminating heap allocations).

> [!interview]
> **A Kubernetes pod running a Java service with a 1 GiB memory limit is repeatedly killed with Exit Code 137 (`OOMKilled`), even though heap usage is only 650 MB. Why?**  
> Exit Code 137 is a kernel cgroup OOMKill triggered when the *total* process RSS exceeds 1 GiB—not just the Java heap. Off-heap regions (Metaspace, ~1 MB per platform thread stack, JIT Code Cache, GC structures, and NIO direct buffers) push total RSS over the limit. Fix it by lowering `-Xmx` / setting `-XX:MaxRAMPercentage=75.0` or raising the container memory limit.

> [!interview]
> **When would you choose Generational ZGC over the default G1GC in a backend service?**  
> Choose G1GC as the balanced default for most microservices where 10–50 ms GC pauses are acceptable. Choose Generational ZGC (`-XX:+UseZGC -XX:+ZGenerational` in Java 21) when strict p99/p999 tail latency SLAs cannot tolerate stop-the-world pauses > 1 ms, especially on larger heaps (4 GB+), trading slightly higher CPU and memory overhead for sub-millisecond pauses.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question JVM & Language Quiz](/practice/quiz/backend-java-jvm-and-language/).

<details>
<summary><strong>1. What is the output of <code>javac OrderService.java</code>?</strong></summary>

A platform-independent `.class` file containing JVM bytecode, not native machine code.
</details>

<details>
<summary><strong>2. Where does loaded class metadata live in modern Java (Java 8+)?</strong></summary>

In **Metaspace** (native off-heap memory), not inside the Java Heap.
</details>

<details>
<summary><strong>3. Why should a 2-second microbenchmark never be used to judge production Java throughput?</strong></summary>

Because the first seconds measure class loading and interpreted/C1 execution before HotSpot's C2 JIT compiler warms up and optimizes hot paths.
</details>

<details>
<summary><strong>4. What flag tells a containerized JVM to size the heap as a percentage of the cgroup memory limit?</strong></summary>

`-XX:MaxRAMPercentage=75.0` (leaving ~25% for Metaspace, thread stacks, Code Cache, and native buffers).
</details>

<details>
<summary><strong>5. Why should teams commit <code>./mvnw</code> or <code>./gradlew</code> to their repository?</strong></summary>

The wrapper pins the exact Maven/Gradle version so every developer and CI runner builds reproducibly without pre-installing a matching global version.
</details>

<details>
<summary><strong>6. What does a Java 21 <code>record</code> generate automatically for you?</strong></summary>

A `final` immutable data carrier with private `final` fields, a canonical constructor, accessor methods, `equals()`, `hashCode()`, and `toString()`.
</details>

---

## Further Reading & Sources

- [OpenJDK: HotSpot Virtual Machine Garbage Collection Tuning Guide](https://docs.oracle.com/en/java/javase/21/gctuning/)
- [JEP 439: Generational ZGC](https://openjdk.org/jeps/439)
- [Eclipse Temurin Docker Images & Container Awareness](https://adoptium.net/)

---

## Next

Next: [Classes, Interfaces and Generics](../01-classes-interfaces-and-generics/README.md) · Track overview: [Track: Java for Backend Engineers](../README.md)
