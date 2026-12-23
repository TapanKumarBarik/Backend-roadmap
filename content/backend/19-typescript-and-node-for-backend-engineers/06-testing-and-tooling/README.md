# Testing and Tooling

<!-- hero: hld -->
**Track 19: TypeScript & Node.js for Backend Engineers · Lesson 7 of 8** · Prerequisites: Lesson 05 (`05-working-with-databases`)

> [!sixty]
> 1. **Unit tests check pure logic; integration tests catch real bugs.** Mocking `pg` hides broken SQL, wrong constraints, and serialization bugs—always test HTTP + DB boundaries against a real PostgreSQL instance (e.g., Docker/Testcontainers).
> 2. **Node.js 22 ships a fast built-in test runner (`node:test`).** For many services, `node --test` + `node:assert/strict` (or `vitest` for TypeScript DX) gives zero-config parallel test execution and coverage.
> 3. **Type-aware ESLint (`typescript-eslint`) catches what `tsc` allows.** Rules like `no-floating-promises` and `no-misused-promises` catch forgotten `await`s before they cause silent unhandled rejections.
> 4. **Multi-stage Dockerfiles keep production images small and safe.** Compile TypeScript in a `builder` stage, copy only `dist/` + `package-lock.json` into a slim runtime stage, run `npm ci --omit=dev`, and run as non-root `USER node`.
> 5. **Never run `tsx` or `devDependencies` in production containers.** Production images should execute pre-compiled `node dist/server.js` with `NODE_ENV=production` for fast startup and minimal attack surface.

## Roadmap

Shipping a TypeScript service that "works on my machine" is easy; shipping one with automated regression gates, zero floating-promise lint bugs, and a lean, non-root container image is what separates hobby projects from production backends.

After this lecture you will be able to:
- Structure unit tests and real HTTP/database integration tests using `node:test` or `vitest`.
- Configure `eslint` (flat config with `typescript-eslint`) and `prettier` so style debates and async bugs are caught in CI.
- Build a multi-stage production `Dockerfile` for Node.js + TypeScript with `npm ci --omit=dev` and a non-root user.
- Assemble a fast CI pipeline (`lint` → `typecheck` → `test` → `build`).

> [!key]
> Automated quality gates—type-aware linting, real integration tests, and reproducible multi-stage container builds—catch async and SQL bugs in seconds during CI rather than hours into a production incident.

---

## Why This Matters

TypeScript (`tsc --noEmit`) checks types, but it **does not** warn you if you forget `await` on `sendAuditLog()` (a floating Promise), nor does it verify that your `INSERT INTO orders` query actually matches PostgreSQL column names. Meanwhile, a naive `Dockerfile` that runs `npm install` and leaves `src/`, `typescript`, and `root` privileges inside the container bloats image size from ~150 MB to 1.2 GB and expands your CVE surface.

---

## 1. Architectural Mental Model: The Testing Pyramid & Multi-Stage Build

Fast feedback comes from layering fast unit tests at the base, real HTTP+DB integration tests at the boundary, and a two-stage container build that discards build tools.

```mermaid
flowchart LR
    subgraph CI["CI Pipeline"]
        Lint["1. ESLint + Prettier"] --> TSC["2. tsc --noEmit"]
        TSC --> Unit["3. Unit Tests (Pure Logic)"]
        Unit --> Int["4. Integration Tests (HTTP + Postgres)"]
    end
    subgraph Docker["Multi-Stage Dockerfile"]
        Build["Stage 1: builder<br/>npm ci + tsc"] -->|Copy dist/ only| Prod["Stage 2: node:22-slim<br/>npm ci --omit=dev + USER node"]
    end
    CI --> Docker
```

> [!model]
> Think of a multi-stage `Dockerfile` like **a restaurant kitchen vs a takeout box**: you use heavy ovens, mixers, and knives (`devDependencies`, `tsc`, `src/`) in the kitchen (`builder` stage), then hand the customer only the finished meal (`dist/` + production deps) in a clean sealed box (`node:22-slim` + `USER node`).

> [!pitfall]
> **Mocking the database in every test.** If you mock `pool.query()` to return `{ rows: [{ id: '1' }] }`, your test suite stays green even when a SQL column is renamed, a `NOT NULL` constraint fails, or a migration is broken. Keep mocks for third-party HTTP APIs; test your own SQL against real PostgreSQL.

---

## 2. Systematic Comparison Grids

### Test Runner & Scope Matrix

| Tool / Layer | Speed | What It Verifies | Mock Policy |
| :--- | :--- | :--- | :--- |
| **`node:test` + `node:assert/strict`** | Very fast (native) | Zero-dependency unit & HTTP tests in Node 22+ | Native `mock` module |
| **Vitest** | Fast (native TS/ESM) | Rich TS assertions, watch mode, coverage | Built-in `vi.fn()` / `vi.spyOn()` |
| **Integration Tests (`supertest` / `fetch` + Postgres)** | Moderate (seconds) | Routing, Zod validation, status codes, real SQL & constraints | **Real DB**; mock only external 3rd-party webhooks |

### CI Gate Order (Fastest-First)

| Gate | Command | Catches |
| :--- | :--- | :--- |
| **1. Format & Lint** | `eslint . --max-warnings 0` | Floating promises, unused vars, style drift |
| **2. Type Check** | `tsc --noEmit` | Type mismatches, missing union branches |
| **3. Test Suite** | `node --test` / `vitest run` | Business logic & HTTP/DB contract regressions |
| **4. Production Build** | `tsc` + `docker build` | Broken imports, missing runtime files |

---

## 3. Production War Story Post-Mortem: The Unawaited Audit Log Crash

| Field | Incident Details |
| :--- | :--- |
| **Severity** | **SEV-2** (Intermittent Pod Restarts Under Load) |
| **Detection / Resolution Time** | Detected via Kubernetes `CrashLoopBackOff` / Fixed in 30 minutes |
| **Impact** |Pods crashed randomly whenever the audit-log microservice returned a timeout |

### What Happened

A checkout handler called `auditLogger.record(event)` without `await`—thinking "we don't need to wait for logging." The code compiled cleanly under `tsc`. Weeks later, when the audit service slowed down, `auditLogger.record()` rejected a Promise. Because nothing awaited or `.catch()`ed it, Node.js exited the entire pod with `UnhandledPromiseRejection`.

### The Fix & Architectural Hardening

Enabled `typescript-eslint`'s `@typescript-eslint/no-floating-promises` rule in CI (`--max-warnings 0`), immediately flagging every unawaited async call across the repository.

---

## 4. Production Implementation: `node:test`, ESLint Flat Config & Multi-Stage `Dockerfile`

````carousel
```typescript
// test/orders.test.ts — clean unit + HTTP boundary test with node:test
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CreateOrderSchema } from '../src/validation.js';

describe('CreateOrderSchema', () => {
  it('accepts valid UUID and positive integer quantity', () => {
    const res = CreateOrderSchema.safeParse({
      productId: '550e8400-e29b-41d4-a716-446655440000',
      quantity: 3,
      role: 'admin', // extra field should be stripped
    });
    assert.equal(res.success, true);
    if (res.success) {
      assert.equal('role' in res.data, false);
    }
  });

  it('rejects negative quantity', () => {
    const res = CreateOrderSchema.safeParse({
      productId: '550e8400-e29b-41d4-a716-446655440000',
      quantity: -1,
    });
    assert.equal(res.success, false);
  });
});
```
<!-- slide -->
```dockerfile
# Dockerfile — lean, reproducible, non-root Node.js 22 production image
FROM node:22-slim AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npx tsc

FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=builder /app/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]
```
````

---

## 5. Hands-On Verification Workflow

Run the standard TypeScript backend verification pipeline locally:

```bash
# 1. Lint with zero-warning tolerance
npx eslint . --max-warnings 0

# 2. Static type check
npx tsc --noEmit

# 3. Run built-in Node test runner (after tsc or with --experimental-strip-types)
node --experimental-strip-types --test test/*.test.ts

# 4. Build and verify non-root user in Docker
docker build -t ts-api:local .
docker run --rm ts-api:local id
```

> [!cheatsheet] Testing and Tooling — Master Cheat Sheet
> ### 1. Testing Strategy
> - **Unit Tests:** Fast, isolated checks for pure domain logic, validators, and error mappers.
> - **Integration Tests:** Real HTTP requests + real PostgreSQL (Docker/Testcontainers) to verify SQL, constraints, and status codes.
>
> ### 2. Linting & Type Checking
> - **`@typescript-eslint/no-floating-promises`:** Mandatory rule to prevent silent `UnhandledPromiseRejection` crashes.
> - **`tsc --noEmit` + `eslint --max-warnings 0`:** Run on every PR before tests.
>
> ### 3. Container Checklist
> - [ ] Multi-stage build: compile in `builder`, copy only `dist/` to `runner`
> - [ ] Install production-only deps via `npm ci --omit=dev`
> - [ ] Set `ENV NODE_ENV=production` and run as `USER node` (never root)
> - [ ] Execute `CMD ["node", "dist/server.js"]` directly (not `npm start`, so `SIGTERM` reaches PID 1)

---

## Interview questions

> [!interview]
> **Why does `tsc --noEmit` not catch forgotten `await` keywords on async functions, and how do you catch them automatically?**  
> Calling an `async` function without `await` is valid TypeScript syntax—it simply evaluates to a `Promise<T>` that is discarded. Enabling `@typescript-eslint/no-floating-promises` in ESLint performs type-aware linting and fails the build whenever a returned Promise is neither awaited, returned, nor `.catch()`ed.

> [!interview]
> **Why should a `Dockerfile` use `CMD ["node", "dist/server.js"]` instead of `CMD ["npm", "start"]`?**  
> Running `npm start` spawns `npm` as PID 1, which often swallows or fails to forward `SIGTERM` cleanly to the child `node` process during Kubernetes pod termination—breaking graceful shutdown. Exec-form `["node", "dist/server.js"]` makes Node PID 1 directly.

> [!interview]
> **What are the benefits of a multi-stage `Dockerfile` for a TypeScript backend?**  
> Stage 1 (`builder`) installs `devDependencies` (`typescript`, `@types/*`, test runners) and compiles `src/` into `dist/`. Stage 2 (`runner`) starts fresh, installs only production dependencies (`npm ci --omit=dev`), copies `dist/`, and runs as non-root `USER node`—shrinking image size, speeding up pulls, and reducing security vulnerabilities.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Testing & Tooling Quiz](/practice/quiz/backend-ts-testing-and-tooling/).

<details>
<summary><strong>1. Which ESLint rule catches unawaited async function calls that could trigger `UnhandledPromiseRejection` crashes?</strong></summary>

`@typescript-eslint/no-floating-promises`.
</details>

<details>
<summary><strong>2. Why is mocking `pool.query()` in every database test dangerous?</strong></summary>

Mocks don't execute real SQL—so broken `JOIN`s, invalid column names, constraint violations, and bad migrations will still pass tests and fail in production.
</details>

<details>
<summary><strong>3. What does `npm ci --omit=dev` do in the final stage of a `Dockerfile`?</strong></summary>

It installs exact locked versions from `package-lock.json` while skipping `devDependencies` (`typescript`, `eslint`, `vitest`, etc.), keeping the production container small.
</details>

<details>
<summary><strong>4. Why should containers switch to `USER node` instead of running as `root`?</strong></summary>

Principle of least privilege: if an attacker exploits an application vulnerability, running as non-root `node` limits what they can modify inside the container or host.
</details>

<details>
<summary><strong>5. Why is `CMD ["node", "dist/server.js"]` preferred over `CMD ["npm", "run", "dev"]` in production?</strong></summary>

`node dist/server.js` runs pre-compiled JavaScript with minimal memory/startup overhead and receives `SIGTERM` directly as PID 1 without `npm` or `tsx` wrappers.
</details>

<details>
<summary><strong>6. What built-in Node.js 22 module lets you write tests and assertions with zero third-party packages?</strong></summary>

`node:test` paired with `node:assert/strict`.
</details>

---

## Further Reading & Sources

- [Node.js Official Docs: Test Runner (`node:test`)](https://nodejs.org/api/test.html)
- [typescript-eslint: Type-Checked Linting](https://typescripteslint.io/getting-started/typed-linting)
- [Docker Docs: Multi-Stage Builds](https://docs.docker.com/build/building/multi-stage/)
- [Vitest Documentation](https://vitest.dev/guide/)

---

## Next

Previous: [Working with Databases](../05-working-with-databases/README.md) · Next: [Capstone: A Small API in TypeScript](../07-capstone-a-small-api-in-typescript/README.md) · Track overview: [Track: TypeScript and Node.js for Backend Engineers](../README.md)
