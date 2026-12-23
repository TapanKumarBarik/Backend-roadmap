# Capstone: A Small API in TypeScript

<!-- hero: hld -->
**Track 19: TypeScript & Node.js for Backend Engineers · Lesson 8 of 8** · Prerequisites: Lessons 00–06 of Track 19

> [!sixty]
> 1. **Layer your API cleanly: HTTP → Validation → Service → Repository.** Routes parse and validate HTTP; services enforce business rules; repositories execute parameterized SQL—never mix SQL queries into route handlers.
> 2. **Separate `/healthz` (liveness) from `/readyz` (readiness).** `/healthz` proves the event loop is alive; `/readyz` runs `SELECT 1` against PostgreSQL so load balancers stop routing traffic if the DB is unreachable.
> 3. **Compose every hardening practice from Lessons 00–06.** Strict `tsconfig.json`, Zod boundary schemas, RFC 9457 errors, `withTransaction`, `keepAliveTimeout = 65_000`, and `SIGTERM` draining belong together in one template.
> 4. **Verify end-to-end with real HTTP + DB integration tests.** Spin up the app on an ephemeral port (`port: 0`), send real `fetch()` requests, and assert both status codes and database state.
> 5. **TypeScript/Node.js vs Python/FastAPI is an engineering tradeoff, not a religion.** Node/TS wins on unified frontend-backend types, non-blocking I/O ergonomics, and V8 JSON speed; Python/FastAPI wins on data/ML ecosystems and Pydantic's built-in OpenAPI/validation synergy.

## Roadmap

In this capstone, you combine every piece of Track 19—strict TypeScript types, async concurrency, HTTP lifecycle, Zod validation, RFC 9457 error handling, PostgreSQL transactions, and automated tests—into a clean, production-shaped **Bookmarks / Short-Link API**, and compare it directly against Python/FastAPI.

After this lecture you will be able to:
- Design a layered TypeScript backend (`config` → `routes` → `service` → `repository`) with zero circular dependencies.
- Implement `POST /links`, `GET /links/:code`, `/healthz`, and `/readyz` with Zod validation and parameterized PostgreSQL queries.
- Write end-to-end HTTP integration tests against your running app and database.
- Articulate the concrete architectural tradeoffs between a TypeScript/Node.js API and an equivalent Python/FastAPI service.

> [!key]
> A production-ready TypeScript API is small, layered, and boring by design: every external input is parsed by a schema, every SQL write is parameterized, every error maps to a consistent contract, and every shutdown drains cleanly.

---

## Why This Matters

Tutorials often show a single 30-line `index.ts` file with inline SQL, `as any` casts, and no shutdown handler. When that file grows to 20 endpoints, it becomes untestable spaghetti. Building a small, cleanly layered capstone once gives you a mental blueprint you can reuse for every service you build in TypeScript.

---

## 1. Architectural Mental Model: Layered Service Blueprint

Each layer has a single responsibility and communicates through explicit TypeScript types:

```mermaid
flowchart TD
    Client["HTTP Client / ALB"] --> Router["HTTP Layer (Hono / node:http)<br/>Request ID, Logging, Keep-Alive"]
    Router --> Val["Boundary Validation (Zod)<br/>unknown -> CreateLinkInput"]
    Val --> Service["Domain Service<br/>Short-code generation, Conflict checks"]
    Service --> Repo["Repository (pg.Pool)<br/>Parameterized SQL + Transactions"]
    Repo --> PG["PostgreSQL"]
    Router --> Err["Global RFC 9457 Error Mapper"]
```

> [!model]
> Think of the layered API like **a well-run restaurant**: the host (`Router` + `Validation`) checks reservations and rejects invalid orders at the door; the chef (`Service`) applies recipes and business rules; the pantry (`Repository`) fetches ingredients safely from storage (`PostgreSQL`).

> [!pitfall]
> **Putting `SELECT 1` database checks inside `/healthz` (Kubernetes liveness probe).** If PostgreSQL blips for 5 seconds, failing `/healthz` causes Kubernetes to **kill and restart** all your Node.js pods—creating a thundering herd on recovery. Keep `/healthz` process-only (liveness) and put the DB check in `/readyz` (readiness).

---

## 2. Systematic Comparison Grid: TypeScript (Node.js) vs Python (FastAPI)

| Dimension | TypeScript + Node.js (Hono / Fastify) | Python + FastAPI (Uvicorn) |
| :--- | :--- | :--- |
| **Type Safety** | Compile-time (`tsc`); erased at runtime (pair with Zod) | Runtime validation via Pydantic + optional `mypy`/`pyright` |
| **Concurrency Model** | Single-threaded V8 + `libuv` event loop (async by default) | `asyncio` event loop (single-thread per worker) + multi-worker Gunicorn/Uvicorn |
| **JSON & HTTP Throughput** | Very high (V8 JIT + `fast-json-stringify`) | High (with `orjson`), typically slightly lower raw RPS per core |
| **Full-Stack Synergy** | Share exact DTOs/schemas (`zod`) directly with React/Next.js | Separate language boundary (bridge via OpenAPI codegen) |
| **CPU / ML Ecosystem** | Limited (`worker_threads` or call external service) | Unmatched (`numpy`, `pandas`, `PyTorch`, C-extensions) |

---

## 3. Production War Story Post-Mortem: The Liveness Probe Restart Storm

| Field | Incident Details |
| :--- | :--- |
| **Severity** | **SEV-1** (Cascading Outage After Brief DB Failover) |
| **Detection / Resolution Time** | Detected via `CrashLoopBackOff` alert / Resolved in 25 minutes |
| **Impact** | A 4-second PostgreSQL primary failover triggered a 12-minute full API outage |

### What Happened

A team wired Kubernetes's `livenessProbe` to `/healthz`, which executed `await pool.query('SELECT 1')`. During a routine 4-second RDS primary failover, every pod's `/healthz` failed, Kubernetes killed all 24 pods simultaneously, and when the DB recovered, all 24 cold-starting pods hammered PostgreSQL at once.

### The Fix & Architectural Hardening

Split health endpoints into **`GET /healthz`** (returns `200` immediately if the event loop responds) for `livenessProbe`, and **`GET /readyz`** (runs `SELECT 1` with a 1s timeout) for `readinessProbe` so load balancers only pause traffic without killing pods.

---

## 4. Production Implementation: Layered Capstone API (`app.ts` + `server.ts`)

````carousel
```typescript
// src/app.ts — testable Hono app with DI repository, Zod, and RFC 9457 errors
import { Hono } from 'hono';
import { z } from 'zod';
import { AppError, NotFoundError, ValidationError, toProblemDetails } from './errors.js';

const CreateLinkSchema = z.object({
  url: z.string().url().max(2048),
  code: z.string().regex(/^[a-zA-Z0-9_-]{4,32}$/).optional(),
});

export interface LinkRecord {
  readonly code: string;
  readonly url: string;
}

export interface LinkRepository {
  create(url: string, code: string): Promise<LinkRecord>;
  findByCode(code: string): Promise<LinkRecord | null>;
  ping(): Promise<boolean>;
}

export function createApp(repo: LinkRepository) {
  const app = new Hono();

  app.get('/healthz', (c) => c.json({ status: 'ok' }, 200));

  app.get('/readyz', async (c) => {
    const ok = await repo.ping();
    return c.json({ status: ok ? 'ready' : 'unavailable' }, ok ? 200 : 503);
  });

  app.post('/links', async (c) => {
    const raw: unknown = await c.req.json().catch(() => {
      throw new AppError(400, 'INVALID_JSON', 'Request body must be valid JSON');
    });
    const parsed = CreateLinkSchema.safeParse(raw);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.flatten().fieldErrors);
    }
    const code = parsed.data.code ?? crypto.randomUUID().slice(0, 8);
    const created = await repo.create(parsed.data.url, code);
    return c.json(created, 201);
  });

  app.get('/links/:code', async (c) => {
    const link = await repo.findByCode(c.req.param('code'));
    if (!link) throw new NotFoundError('Link', c.req.param('code'));
    return c.json(link, 200);
  });

  app.onError((err, c) => {
    const requestId = c.req.header('x-request-id') ?? crypto.randomUUID();
    const mapped = toProblemDetails(err, requestId);
    if (mapped.status === 500) console.error({ requestId, err });
    return c.json(mapped.body, mapped.status as 400 | 404 | 422 | 500, {
      'Content-Type': 'application/problem+json',
    });
  });

  return app;
}
```
<!-- slide -->
```typescript
// test/app.test.ts — end-to-end app test without mocking HTTP parsing/validation
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, type LinkRecord, type LinkRepository } from '../src/app.js';

function makeInMemoryRepo(): LinkRepository {
  const store = new Map<string, LinkRecord>();
  return {
    async create(url, code) {
      const rec = { url, code };
      store.set(code, rec);
      return rec;
    },
    async findByCode(code) {
      return store.get(code) ?? null;
    },
    async ping() {
      return true;
    },
  };
}

describe('Capstone Links API', () => {
  it('creates and retrieves a short link', async () => {
    const app = createApp(makeInMemoryRepo());

    const res = await app.request('/links', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://backendroadmap.com', code: 'roadmap1' }),
    });
    assert.equal(res.status, 201);

    const getRes = await app.request('/links/roadmap1');
    assert.equal(getRes.status, 200);
    assert.deepEqual(await getRes.json(), {
      url: 'https://backendroadmap.com',
      code: 'roadmap1',
    });
  });

  it('returns 422 Problem Details on invalid URL', async () => {
    const app = createApp(makeInMemoryRepo());
    const res = await app.request('/links', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'not-a-url' }),
    });
    assert.equal(res.status, 422);
    assert.equal(res.headers.get('content-type')?.includes('application/problem+json'), true);
  });
});
```
````

---

## 5. Hands-On Verification Workflow

Verify the entire capstone locally:

```bash
# 1. Type-check and lint
npx tsc --noEmit && npx eslint . --max-warnings 0

# 2. Run capstone integration tests
node --experimental-strip-types --test test/app.test.ts

# 3. Smoke-test endpoints when running locally
curl -s http://localhost:3000/healthz
curl -s -X POST http://localhost:3000/links \
  -H "Content-Type: application/json" \
  -d '{"url":"https://example.com","code":"demo01"}'
```

> [!cheatsheet] Capstone: A Small API in TypeScript — Master Cheat Sheet
> ### 1. Clean Layered Architecture
> - **Routes:** Parse HTTP, call Zod, map domain results to status codes.
> - **Service / Repository:** Accept typed inputs, run parameterized SQL + transactions, throw `AppError` subclasses on domain failures.
>
> ### 2. Health & Operations
> - **`/healthz` (Liveness):** Process/event-loop only (never query the DB here!).
> - **`/readyz` (Readiness):** Checks DB connectivity (`SELECT 1`) so traffic pauses cleanly during DB failovers.
>
> ### 3. Production Launch Checklist
> - [ ] `strict: true` + `noUncheckedIndexedAccess: true` in `tsconfig.json`
> - [ ] `no-floating-promises` enabled in ESLint
> - [ ] `keepAliveTimeout = 65_000` and `headersTimeout = 66_000` behind 60s load balancers
> - [ ] Graceful `SIGTERM` draining (`server.close()` → `pool.end()`)
> - [ ] Multi-stage non-root `Dockerfile` running `node dist/server.js`

---

## Interview questions

> [!interview]
> **Why should Kubernetes `livenessProbe` (`/healthz`) NOT query PostgreSQL, while `readinessProbe` (`/readyz`) SHOULD?**  
> If `/healthz` queries PostgreSQL, a brief database failover causes Kubernetes to kill and restart all healthy application pods, triggering a cold-start thundering herd. Keeping `/healthz` process-only restarts pods only when the event loop is wedged, while `/readyz` temporarily removes pods from the load balancer until the DB recovers.

> [!interview]
> **How does dependency injection (passing `LinkRepository` into `createApp(repo)`) improve testability in TypeScript?**  
> `createApp(repo)` decouples HTTP routing, Zod validation, and RFC 9457 error formatting from a global database singleton. Unit/API tests can inject an in-memory `LinkRepository`, while integration tests inject the real `PgLinkRepository`—without monkey-patching modules.

> [!interview]
> **When would you choose TypeScript + Node.js over Python + FastAPI for a new backend service, and vice versa?**  
> Choose TypeScript + Node.js when sharing types/Zod schemas with a TypeScript frontend, building I/O-heavy APIs/BFFs/WebSockets, or optimizing V8 JSON throughput. Choose Python + FastAPI when the service integrates tightly with ML/data-science libraries (`numpy`, `PyTorch`) or when the team's ecosystem is Python-first.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Capstone TypeScript API Quiz](/practice/quiz/backend-ts-capstone-api/).

<details>
<summary><strong>1. What is the difference between `/healthz` (liveness) and `/readyz` (readiness)?</strong></summary>

`/healthz` checks whether the Node.js process/event loop is alive (no DB call); `/readyz` verifies downstream dependencies like PostgreSQL so load balancers stop routing traffic when the DB is down without killing the pod.
</details>

<details>
<summary><strong>2. Why does `createApp(repo)` accept a `LinkRepository` interface instead of importing `pool` directly?</strong></summary>

Dependency injection makes the HTTP layer easy to test with either an in-memory fake or a real PostgreSQL repository, and prevents tight coupling to global state.
</details>

<details>
<summary><strong>3. What happens in `createApp` if a client sends malformed JSON (`{bad json`) to `POST /links`?</strong></summary>

`c.req.json().catch(...)` throws `AppError(400, 'INVALID_JSON', ...)`, which the global `onError` handler converts into a clean `400` `application/problem+json` response.
</details>

<details>
<summary><strong>4. Why does `app.request(...)` in Hono make testing faster and cleaner?</strong></summary>

It invokes the full Hono router, middleware, validation, and error-handler pipeline using standard Web `Request`/`Response` objects without even needing to bind a TCP port.
</details>

<details>
<summary><strong>5. In what order should shutdown clean up resources when `SIGTERM` arrives?</strong></summary>

First stop accepting new HTTP connections and drain in-flight requests (`server.close()`), then close the PostgreSQL connection pool (`pool.end()`), then exit `0`.
</details>

<details>
<summary><strong>6. What is one major advantage of TypeScript + Zod over Python + FastAPI when a React/Next.js frontend consumes the API?</strong></summary>

Frontend and backend can share the exact same Zod schemas and TypeScript types in a monorepo, catching API contract mismatches at compile time.
</details>

---

## Further Reading & Sources

- [Kubernetes Docs: Configure Liveness, Readiness and Startup Probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/)
- [Hono Testing Guide](https://hono.dev/docs/guides/testing)
- [12-Factor App Methodology](https://12factor.net/)

---

## Next

Previous: [Testing and Tooling](../06-testing-and-tooling/README.md) · Track overview: [Track: TypeScript and Node.js for Backend Engineers](../README.md)
