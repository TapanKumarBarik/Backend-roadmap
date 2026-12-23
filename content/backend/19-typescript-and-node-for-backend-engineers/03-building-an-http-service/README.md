# Building an HTTP Service

<!-- hero: hld -->
**Track 19: TypeScript & Node.js for Backend Engineers · Lesson 4 of 8** · Prerequisites: Lesson 02 (`02-the-event-loop-promises-and-async-await`), HTTP Basics (`01-request-response-fundamentals`)

> [!sixty]
> 1. **Every framework wraps `node:http` (or Web `Request`/`Response`).** Express, Fastify, and Hono differ in ergonomics and throughput, but underneath they parse the same TCP byte stream into routes, headers, and bodies.
> 2. **Keep-Alive timeouts must outlast your load balancer.** Node.js defaults `keepAliveTimeout` to 5 seconds; behind an AWS ALB (60s idle timeout), set `server.keepAliveTimeout = 65_000` and `server.headersTimeout = 66_000` to prevent `502` races.
> 3. **Middleware is an onion pipeline.** Request IDs, structured logging (`pino`), auth, and rate limiting run before your handler and wrap the response on the way out.
> 4. **Validate environment config at startup, not per request.** Parse `PORT`, `DATABASE_URL`, and secrets once on boot so a missing env var fails fast instead of crashing at 3 AM on a rare code path.
> 5. **Graceful `SIGTERM` shutdown prevents dropped requests.** Stop accepting new connections (`server.close()`), wait for in-flight requests to drain, close DB pools, and exit cleanly.

## Roadmap

Writing `http.createServer` takes five lines, yet production HTTP services fail in subtle ways: `502` Keep-Alive races behind load balancers, unlogged request crashes, missing config at runtime, and dropped connections during rolling deploys.

After this lecture you will be able to:
- Build a minimal HTTP service using Node's native `node:http` module and understand how frameworks like Fastify and Hono layer on top.
- Structure routes, middleware, and typed startup configuration cleanly.
- Configure `keepAliveTimeout` and `headersTimeout` to avoid load-balancer `502 Bad Gateway` errors.
- Implement structured JSON logging (`pino`) and graceful `SIGTERM`/`SIGINT` connection draining.

> [!key]
> A production HTTP service is defined less by its route syntax and more by its operational boundaries: startup config validation, structured request logging, proxy-safe socket timeouts, and graceful shutdown.

---

## Why This Matters

In local development, `localhost:3000` never receives a `SIGTERM` during a rolling Kubernetes deploy, never sits behind an AWS ALB with a 60-second idle pool, and rarely gets hit by 500 concurrent requests. Production does all three on day one. Understanding the lifecycle of a Node.js HTTP server—from boot config to middleware pipeline to socket draining—turns fragile demo servers into reliable services.

---

## 1. Architectural Mental Model: Request Pipeline & Server Lifecycle

An HTTP request enters the Node.js process through `node:http`, passes through ordered middleware, reaches a typed route handler, and drains cleanly on shutdown.

```mermaid
flowchart LR
    LB["Load Balancer / ALB<br/>(idle_timeout: 60s)"] -->|HTTP Keep-Alive| Node["node:http Server<br/>(keepAliveTimeout: 65s)"]
    Node --> MW1["1. Request ID + Pino Logger"]
    MW1 --> MW2["2. Auth / Rate Limit"]
    MW2 --> Route["3. Route Handler"]
    Route --> Resp["JSON Response + Status"]
```

> [!model]
> Think of middleware as **airport security checkpoints**: every passenger (request) gets a boarding pass (`requestId`), passes through screening (auth, body parsing, validation), reaches their gate (route handler), and has their departure logged on the way out.

> [!pitfall]
> **Leaving Node's default 5-second `keepAliveTimeout` behind a 60-second load balancer.** When the ALB reuses an idle socket at second 5.01 while Node sends `FIN`, the kernel replies `RST` and the ALB returns `502 Bad Gateway` to users—with zero errors in your Node logs.

---

## 2. Systematic Comparison Grids

### Node.js HTTP Frameworks Comparison

| Framework | Core Abstraction | TypeScript Ergonomics | Performance / Footprint | Best Fit |
| :--- | :--- | :--- | :--- | :--- |
| **`node:http`** | Raw `IncomingMessage` / `ServerResponse` | Low-level (manual routing/parsing) | Highest raw baseline | Learning internals, ultra-minimal proxies |
| **Fastify** | Schema-first (`Ajv` JSON Schema) + plugins | Strong (with TypeBox/Zod providers) | Very high (optimized JSON serialization) | High-throughput Node.js microservices |
| **Hono** | Web Standard `Request`/`Response` | Best-in-class inferred route/RPC types | Very high; runs on Node, Workers, Bun, Deno | Portable TypeScript APIs & edge/Node services |
| **Express (v5)** | Callback middleware `(req, res, next)` | Moderate (requires `@types/express`) | Moderate | Legacy codebases & massive middleware ecosystem |

### Critical Server Timeout Settings (`node:http`)

| Property | Node Default | Production Setting (Behind 60s ALB) | Why |
| :--- | :--- | :--- | :--- |
| **`server.keepAliveTimeout`** | `5000` ms | `65_000` ms | Must be strictly greater than LB idle timeout |
| **`server.headersTimeout`** | `60_000` ms | `66_000` ms | Must be strictly greater than `keepAliveTimeout` |
| **`server.requestTimeout`** | `300_000` ms | `30_000` ms | Caps slow-loris / hung request bodies |

---

## 3. Production War Story Post-Mortem: Rolling Deploys Dropping Active Checkouts

| Field | Incident Details |
| :--- | :--- |
| **Severity** | **SEV-2** (5xx Errors During Every Deployment) |
| **Detection / Resolution Time** | Detected via deploy canary alerts / Fixed in 25 minutes |
| **Impact** | ~300 active checkout requests failed with `ECONNRESET` during each Kubernetes rollout |

### What Happened

Every time the team deployed a new container image, error rates spiked for 5 seconds. The app had no `SIGTERM` handler—so Kubernetes sent `SIGTERM`, waited, or the Node process exited immediately on `SIGINT`, severing open TCP sockets mid-response.

### The Fix & Architectural Hardening

Added a `SIGTERM` / `SIGINT` handler that stops accepting new connections (`server.close()`), lets in-flight requests finish, closes the database pool, and forces exit only after a safety deadline (e.g., 10 seconds).

---

## 4. Production Implementation: Typed Config, Raw `node:http` & Hono Service

````carousel
```typescript
// src/config.ts — fail-fast startup configuration
export interface AppConfig {
  readonly port: number;
  readonly nodeEnv: 'development' | 'production' | 'test';
  readonly logLevel: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const port = Number(env['PORT'] ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT: ${env['PORT']}`);
  }
  const rawEnv = env['NODE_ENV'] ?? 'development';
  if (rawEnv !== 'development' && rawEnv !== 'production' && rawEnv !== 'test') {
    throw new Error(`Invalid NODE_ENV: ${rawEnv}`);
  }
  return {
    port,
    nodeEnv: rawEnv,
    logLevel: env['LOG_LEVEL'] ?? 'info',
  };
}
```
<!-- slide -->
```typescript
// src/server.ts — production-hardened node:http server with graceful shutdown
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { loadConfig } from './config.js';

const config = loadConfig();

const server = http.createServer((req, res) => {
  const requestId = req.headers['x-request-id'] ?? randomUUID();
  res.setHeader('x-request-id', String(requestId));

  if (req.method === 'GET' && req.url === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', requestId }));
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not Found', requestId }));
});

server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
server.requestTimeout = 30_000;

server.listen(config.port, '0.0.0.0', () => {
  console.log(JSON.stringify({ event: 'listening', port: config.port }));
});

function shutdown(signal: string): void {
  console.log(JSON.stringify({ event: 'shutdown_start', signal }));
  server.close(() => {
    console.log(JSON.stringify({ event: 'shutdown_complete' }));
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
```
````

---

## 5. Hands-On Verification Workflow

Test binding, request IDs, and graceful shutdown locally:

```bash
# Start server and inspect headers + status
curl -i http://localhost:3000/healthz

# Verify 404 JSON shape
curl -i http://localhost:3000/unknown
```

> [!cheatsheet] Building an HTTP Service — Master Cheat Sheet
> ### 1. Server Hardening
> - **`keepAliveTimeout = 65_000`**, **`headersTimeout = 66_000`** behind 60s load balancers.
> - **Bind to `0.0.0.0`** inside containers so Docker/K8s port forwarding can reach the process.
>
> ### 2. Structure & Observability
> - **Startup Config:** Validate `process.env` once at boot; crash immediately if a required secret or port is invalid.
> - **Structured Logging:** Emit JSON logs with `requestId`, `method`, `path`, `status`, and `durationMs` (e.g., `pino`).
>
> ### 3. Graceful Shutdown Checklist
> - [ ] Handle `SIGTERM` and `SIGINT`
> - [ ] Call `server.close()` to stop accepting new connections while draining in-flight requests
> - [ ] Close DB pools and Redis clients inside the `server.close()` callback
> - [ ] Attach a `.unref()` safety timeout so hung sockets don't block container exit forever

---

## Interview questions

> [!interview]
> **Why must `server.keepAliveTimeout` and `server.headersTimeout` be tuned when deploying Node.js behind an AWS ALB?**  
> Node.js defaults `keepAliveTimeout` to 5 seconds, whereas AWS ALB's idle timeout is 60 seconds. If Node closes a pooled socket right as the ALB reuses it, the kernel sends TCP `RST` and the ALB returns `502 Bad Gateway`. Setting `keepAliveTimeout = 65_000` and `headersTimeout = 66_000` ensures the ALB always closes idle sockets first.

> [!interview]
> **How do you implement zero-downtime graceful shutdown in a Node.js HTTP server?**  
> Listen for `SIGTERM` (sent by Kubernetes/Docker before killing a pod). Call `server.close()` so the server stops accepting new connections while allowing active requests to complete, close database connection pools in the callback, and add a `.unref()` fallback timer (e.g., 10s) to force exit if a client hangs.

> [!interview]
> **Why should environment variables be validated at startup rather than read lazily inside route handlers?**  
> Reading `process.env.STRIPE_SECRET` lazily inside a rarely hit checkout handler means a missing variable only surfaces when a customer hits that endpoint in production. Validating all config on startup fails fast during deployment before traffic shifts to the new pod.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Building an HTTP Service Quiz](/practice/quiz/backend-ts-building-http-service/).

<details>
<summary><strong>1. What is Node.js's default `server.keepAliveTimeout`, and why is it problematic behind a 60s load balancer?</strong></summary>

5,000 ms (5 seconds). Because it is shorter than the load balancer's 60s idle pool, the load balancer can send a request on a socket just as Node closes it, causing `502 Bad Gateway`.
</details>

<details>
<summary><strong>2. Why should `server.headersTimeout` always be greater than `server.keepAliveTimeout`?</strong></summary>

If `headersTimeout` is less than or equal to `keepAliveTimeout`, Node may prematurely time out headers on a reused Keep-Alive connection.
</details>

<details>
<summary><strong>3. What does `setTimeout(..., 10_000).unref()` do during graceful shutdown?</strong></summary>

It schedules a 10-second fallback force-exit timer that will NOT keep the event loop alive on its own if `server.close()` finishes cleanly in 50 ms.
</details>

<details>
<summary><strong>4. Why should a containerized Node.js server bind to `0.0.0.0` instead of `127.0.0.1`?</strong></summary>

`127.0.0.1` only accepts loopback connections from inside the container itself, blocking traffic from Docker port mappings or Kubernetes Services.
</details>

<details>
<summary><strong>5. Why do production Node.js services prefer `pino` JSON logs over `console.log('User logged in')`?</strong></summary>

Structured JSON logs are machine-parseable by log aggregators (Datadog, Loki, CloudWatch) for filtering by `requestId`, `status`, or `durationMs`, and `pino` minimizes main-thread serialization overhead.
</details>

<details>
<summary><strong>6. What is the purpose of propagating an `x-request-id` header through middleware?</strong></summary>

It correlates every log line and downstream service call belonging to a single user request, making distributed debugging possible.
</details>

---

## Further Reading & Sources

- [Node.js `node:http` API Documentation](https://nodejs.org/api/http.html)
- [Fastify Documentation](https://fastify.dev/docs/latest/)
- [Hono Documentation](https://hono.dev/docs/)
- [Pino Logger Documentation](https://getpino.io/)

---

## Next

Previous: [The Event Loop, Promises and async/await](../02-the-event-loop-promises-and-async-await/README.md) · Next: [Validation and Error Handling](../04-validation-and-error-handling/README.md) · Track overview: [Track: TypeScript and Node.js for Backend Engineers](../README.md)
